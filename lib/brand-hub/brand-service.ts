import "server-only";

import { and, asc, eq, ne, sql } from "drizzle-orm";

import { getDb, getDbTx, type AppDatabase } from "@/db";
import { brandFacts, brands, draftFactLinks, sessions } from "@/db/schema";
import {
  defaultBrandUrlExtractorAgent,
  type BrandUrlExtractorAgent,
} from "@/lib/agents/brand-extractor";
import type { AccessibleBrand, SessionContext } from "@/lib/auth/types";
import {
  holdDraftsCitingDeletedFact,
  invalidateOutdatedFactLinks,
} from "@/lib/brand-hub/fact-invalidation";
import {
  defaultScraperClient,
  type ScraperServiceClient,
} from "@/lib/scraper-client";
import {
  ConflictError,
  NotFoundError,
  UnprocessableEntityError,
} from "@/lib/server/errors";
import {
  defaultExecutionTracer,
  type ExecutionTracer,
} from "@/lib/server/execution-tracer";
import type {
  BrandProfileUpdateInput,
  CreateBrandFactInput,
  CrisisToggleInput,
  UpdateBrandFactInput,
} from "@/lib/validations/brand";
import {
  slugifyFactKey,
  type OnboardingInput,
} from "@/lib/validations/onboarding";

/**
 * Coordinates Brand Hub operations: onboarding, brand profile updates,
 * UU PDP cascade deletion, Crisis Lock toggles, versioned facts + invalidation,
 * and URL-to-facts extraction.
 */
export class BrandHubService {
  constructor(
    private readonly readDbProvider: () => AppDatabase = getDb,
    private readonly txDbProvider: () => AppDatabase = getDbTx,
    private readonly scraperClient: ScraperServiceClient = defaultScraperClient,
    private readonly extractorAgent: BrandUrlExtractorAgent = defaultBrandUrlExtractorAgent,
    private readonly tracer: ExecutionTracer = defaultExecutionTracer,
  ) {}

  public async getOnboardingState(brandId: string) {
    const facts = await this.readDbProvider()
      .select({
        id: brandFacts.id,
        category: brandFacts.category,
        key: brandFacts.key,
        value: brandFacts.value,
        sourceUrl: brandFacts.sourceUrl,
        version: brandFacts.version,
        updatedAt: brandFacts.updatedAt,
      })
      .from(brandFacts)
      .where(eq(brandFacts.brandId, brandId))
      .orderBy(asc(brandFacts.createdAt));

    return facts.map((fact) => ({
      ...fact,
      updatedAt: fact.updatedAt.toISOString(),
    }));
  }

  public async completeOnboarding(params: {
    session: SessionContext;
    brand: AccessibleBrand;
    input: OnboardingInput;
  }) {
    const { session, brand, input } = params;
    const startedAt = Date.now();
    const now = new Date();
    const sourceUrl = input.websiteUrl || null;

    const coreFacts: Array<{ category: string; key: string; value: string }> = [
      { category: "layanan", key: "layanan_utama", value: input.primaryProduct },
    ];
    if (input.pricingInfo) {
      coreFacts.push({
        category: "harga",
        key: "daftar_harga_utama",
        value: input.pricingInfo,
      });
    }
    if (input.operationalHours) {
      coreFacts.push({
        category: "operasional",
        key: "jam_operasional",
        value: input.operationalHours,
      });
    }
    if (input.businessEmail) {
      coreFacts.push({
        category: "kontak",
        key: "email_bisnis",
        value: input.businessEmail,
      });
    }
    if (input.businessPhone) {
      coreFacts.push({
        category: "kontak",
        key: "whatsapp_bisnis",
        value: input.businessPhone,
      });
    }
    for (const extra of input.additionalFacts) {
      coreFacts.push({
        category: extra.category,
        key: slugifyFactKey(extra.key),
        value: extra.value,
      });
    }

    const deduplicatedFacts = Array.from(
      new Map(
        coreFacts.map((fact) => [`${fact.category}:${fact.key}`, fact]),
      ).values(),
    );

    return this.txDbProvider().transaction(async (tx) => {
      const [updatedBrand] = await tx
        .update(brands)
        .set({
          name: input.name,
          industry: input.industry,
          companySize: input.companySize,
          websiteUrl: input.websiteUrl || null,
          businessEmail: input.businessEmail || null,
          businessPhone: input.businessPhone || null,
          location: input.location || null,
          targetAudience: input.targetAudience,
          bio: input.bio,
          toneOfVoice: input.toneOfVoice,
          primaryChannels: input.primaryChannels,
          colors: {
            primary: input.primaryColor || "#171717",
            secondary: brand.colors.secondary ?? "#525252",
            accent: input.accentColor || "#b91c1c",
          },
          onboardingCompletedAt: now,
          autoReplyApprovedAt: input.approveAutoReply ? now : null,
          updatedAt: now,
        })
        .where(eq(brands.id, brand.id))
        .returning({
          id: brands.id,
          name: brands.name,
          onboardingCompletedAt: brands.onboardingCompletedAt,
        });

      // Batch-fetch existing facts once instead of querying per item inside the loop.
      const existingFacts = await tx
        .select({
          id: brandFacts.id,
          category: brandFacts.category,
          key: brandFacts.key,
          value: brandFacts.value,
          sourceUrl: brandFacts.sourceUrl,
          version: brandFacts.version,
        })
        .from(brandFacts)
        .where(eq(brandFacts.brandId, brand.id));

      const existingMap = new Map(
        existingFacts.map((f) => [`${f.category}:${f.key}`, f]),
      );

      let factsSaved = 0;
      let invalidatedDraftCount = 0;
      const toInsert: Array<typeof brandFacts.$inferInsert> = [];

      for (const item of deduplicatedFacts) {
        const existing = existingMap.get(`${item.category}:${item.key}`);
        // The wizard prefills from facts under other keys; a copy would outlive a later edit.
        if (
          !existing &&
          existingFacts.some(
            (fact) =>
              fact.category === item.category && fact.value === item.value,
          )
        ) {
          continue;
        }
        if (!existing) {
          toInsert.push({
            brandId: brand.id,
            category: item.category,
            key: item.key,
            value: item.value,
            sourceUrl,
            version: 1,
            updatedAt: now,
          });
          factsSaved += 1;
          continue;
        }

        const valueChanged = existing.value !== item.value;
        const sourceChanged = existing.sourceUrl !== sourceUrl;
        if (valueChanged || sourceChanged) {
          const nextVersion = existing.version + 1;
          await tx
            .update(brandFacts)
            .set({
              value: item.value,
              sourceUrl,
              version: nextVersion,
              updatedAt: now,
            })
            .where(eq(brandFacts.id, existing.id));

          if (valueChanged) {
            const invalidation = await invalidateOutdatedFactLinks(tx, {
              brandId: brand.id,
              factId: existing.id,
              factKey: item.key,
              oldVersion: existing.version,
              newVersion: nextVersion,
              previousValue: existing.value,
              newValue: item.value,
            });
            invalidatedDraftCount += invalidation.invalidatedDraftCount;
          }
          factsSaved += 1;
        }
      }

      if (toInsert.length > 0) {
        await tx.insert(brandFacts).values(toInsert);
      }

      await this.tracer.record(
        {
          brandId: brand.id,
          runPrefix: "onb",
          toolName: "complete_onboarding",
          inputJson: {
            isGuest: session.isGuest,
            industry: input.industry,
            channelCount: input.primaryChannels.length,
          },
          outputJson: {
            brandId: updatedBrand.id,
            factsSaved,
            invalidatedDraftCount,
          },
          startedAtMs: startedAt,
        },
        tx,
      );

      return {
        brandId: updatedBrand.id,
        name: updatedBrand.name,
        factsSaved,
        invalidatedDraftCount,
      };
    });
  }

  public async getBrand(brandId: string) {
    const [brand] = await this.readDbProvider()
      .select()
      .from(brands)
      .where(eq(brands.id, brandId))
      .limit(1);

    if (!brand) {
      throw new NotFoundError("Brand tidak ditemukan.");
    }
    return brand;
  }

  public async updateBrandProfile(
    brandId: string,
    input: BrandProfileUpdateInput,
  ) {
    const startedAt = Date.now();
    const now = new Date();

    const updated = await this.txDbProvider().transaction(async (tx) => {
      const [existing] = await tx
        .select({
          colors: brands.colors,
          onboardingCompletedAt: brands.onboardingCompletedAt,
        })
        .from(brands)
        .where(eq(brands.id, brandId))
        .limit(1);

      const [brand] = await tx
        .update(brands)
        .set({
          name: input.name,
          industry: input.industry,
          companySize: input.companySize,
          websiteUrl: input.websiteUrl || null,
          ...(input.logoUrl !== undefined
            ? { logoUrl: input.logoUrl || null }
            : {}),
          location: input.location || null,
          bio: input.bio,
          targetAudience: input.targetAudience,
          toneOfVoice: input.toneOfVoice,
          primaryChannels: input.primaryChannels,
          businessEmail: input.businessEmail || null,
          businessPhone: input.businessPhone || null,
          colors: {
            primary: input.primaryColor || "#171717",
            secondary: existing?.colors?.secondary ?? "#525252",
            accent: input.accentColor || "#b91c1c",
          },
          onboardingCompletedAt: existing?.onboardingCompletedAt ?? now,
          updatedAt: now,
        })
        .where(eq(brands.id, brandId))
        .returning();

      await this.tracer.record(
        {
          brandId,
          runPrefix: "brand",
          toolName: "update_brand_profile",
          inputJson: {
            industry: input.industry,
            channelCount: input.primaryChannels.length,
          },
          outputJson: {
            brandId: brand.id,
            name: brand.name,
          },
          startedAtMs: startedAt,
        },
        tx,
      );

      return brand;
    });

    return {
      ...updated,
      onboardingCompletedAt: updated.onboardingCompletedAt
        ? updated.onboardingCompletedAt.toISOString()
        : null,
    };
  }

  public async deleteBrandCascade(session: SessionContext, brandId: string) {
    return this.txDbProvider().transaction(async (tx) => {
      const ownerClause = session.isGuest
        ? eq(brands.guestSessionId, session.sessionId)
        : session.user
          ? eq(brands.ownerUserId, session.user.id)
          : null;

      let nextActiveBrandId: string | null = null;
      if (ownerClause) {
        const [fallbackBrand] = await tx
          .select({ id: brands.id })
          .from(brands)
          .where(and(ownerClause, ne(brands.id, brandId)))
          .orderBy(asc(brands.createdAt))
          .limit(1);
        nextActiveBrandId = fallbackBrand?.id ?? null;
      }

      await tx
        .update(sessions)
        .set({ activeBrandId: nextActiveBrandId })
        .where(eq(sessions.id, session.sessionId));

      await tx.delete(brands).where(eq(brands.id, brandId));

      return { deletedBrandId: brandId, nextActiveBrandId };
    });
  }

  public async toggleCrisis(
    session: SessionContext,
    brandId: string,
    input: CrisisToggleInput,
  ) {
    const startedAt = Date.now();
    return this.txDbProvider().transaction(async (tx) => {
      const [brand] = await tx
        .update(brands)
        .set({
          automationPaused: input.automationPaused,
          updatedAt: new Date(),
        })
        .where(eq(brands.id, brandId))
        .returning({
          id: brands.id,
          automationPaused: brands.automationPaused,
        });

      await this.tracer.record(
        {
          brandId,
          runPrefix: "crisis",
          toolName: "pause_automation",
          inputJson: {
            automationPaused: input.automationPaused,
            reason: input.reason ?? null,
            actorType: session.isGuest ? "guest" : "user",
          },
          outputJson: {
            automationPaused: brand.automationPaused,
          },
          startedAtMs: startedAt,
        },
        tx,
      );

      return brand;
    });
  }

  public async listFacts(brandId: string) {
    const db = this.readDbProvider();
    const [facts, linkCounts] = await Promise.all([
      db
        .select({
          id: brandFacts.id,
          category: brandFacts.category,
          key: brandFacts.key,
          value: brandFacts.value,
          sourceUrl: brandFacts.sourceUrl,
          version: brandFacts.version,
          updatedAt: brandFacts.updatedAt,
        })
        .from(brandFacts)
        .where(eq(brandFacts.brandId, brandId))
        .orderBy(asc(brandFacts.category), asc(brandFacts.key)),
      db
        .select({
          factId: draftFactLinks.factId,
          draftCount: sql<number>`count(distinct ${draftFactLinks.draftId})::int`,
        })
        .from(draftFactLinks)
        .where(eq(draftFactLinks.brandId, brandId))
        .groupBy(draftFactLinks.factId),
    ]);

    const countMap = new Map(
      linkCounts.map((row) => [row.factId, Number(row.draftCount)]),
    );

    return facts.map((fact) => ({
      ...fact,
      updatedAt: fact.updatedAt.toISOString(),
      linkedDraftCount: countMap.get(fact.id) ?? 0,
    }));
  }

  public async createFact(brandId: string, input: CreateBrandFactInput) {
    const normalizedKey = slugifyFactKey(input.key);
    const startedAt = Date.now();
    const db = this.txDbProvider();

    const existingDuplicate = await db
      .select({ id: brandFacts.id })
      .from(brandFacts)
      .where(
        and(
          eq(brandFacts.brandId, brandId),
          eq(brandFacts.category, input.category),
          eq(brandFacts.key, normalizedKey),
        ),
      )
      .limit(1);

    if (existingDuplicate.length > 0) {
      throw new ConflictError(
        `Fakta dengan kategori "${input.category}" dan kunci "${normalizedKey}" sudah ada. Sunting fakta tersebut agar riwayat versi tetap terjaga.`,
      );
    }

    const created = await db.transaction(async (tx) => {
      const [fact] = await tx
        .insert(brandFacts)
        .values({
          brandId,
          category: input.category,
          key: normalizedKey,
          value: input.value,
          sourceUrl: input.sourceUrl || null,
          version: 1,
        })
        .returning();

      await this.tracer.record(
        {
          brandId,
          runPrefix: "fact",
          toolName: "create_brand_fact",
          inputJson: {
            category: fact.category,
            key: fact.key,
          },
          outputJson: {
            factId: fact.id,
            version: fact.version,
          },
          startedAtMs: startedAt,
        },
        tx,
      );

      return fact;
    });

    return {
      id: created.id,
      category: created.category,
      key: created.key,
      value: created.value,
      sourceUrl: created.sourceUrl,
      version: created.version,
      updatedAt: created.updatedAt.toISOString(),
      linkedDraftCount: 0,
    };
  }

  public async updateFact(
    brandId: string,
    factId: string,
    input: UpdateBrandFactInput,
  ) {
    const normalizedKey = slugifyFactKey(input.key);
    const nextSourceUrl = input.sourceUrl || null;
    const startedAt = Date.now();
    const db = this.txDbProvider();

    const [existing] = await db
      .select()
      .from(brandFacts)
      .where(and(eq(brandFacts.id, factId), eq(brandFacts.brandId, brandId)))
      .limit(1);

    if (!existing) {
      throw new NotFoundError("Fakta tidak ditemukan.");
    }

    const valueChanged = existing.value !== input.value;
    const metaChanged =
      existing.category !== input.category ||
      existing.key !== normalizedKey ||
      existing.sourceUrl !== nextSourceUrl;

    if (!valueChanged && !metaChanged) {
      return {
        fact: {
          id: existing.id,
          category: existing.category,
          key: existing.key,
          value: existing.value,
          sourceUrl: existing.sourceUrl,
          version: existing.version,
          updatedAt: existing.updatedAt.toISOString(),
        },
        invalidatedDraftCount: 0,
        approvalCreatedCount: 0,
      };
    }

    const nextVersion = existing.version + 1;
    const now = new Date();

    const result = await db.transaction(async (tx) => {
      const [updated] = await tx
        .update(brandFacts)
        .set({
          category: input.category,
          key: normalizedKey,
          value: input.value,
          sourceUrl: nextSourceUrl,
          version: nextVersion,
          updatedAt: now,
        })
        .where(and(eq(brandFacts.id, factId), eq(brandFacts.brandId, brandId)))
        .returning();

      const invalidation = valueChanged
        ? await invalidateOutdatedFactLinks(tx, {
            brandId,
            factId,
            factKey: updated.key,
            oldVersion: existing.version,
            newVersion: nextVersion,
            previousValue: existing.value,
            newValue: updated.value,
          })
        : { invalidatedDraftCount: 0, approvalCreatedCount: 0 };

      await this.tracer.record(
        {
          brandId,
          runPrefix: "fact",
          toolName: "update_brand_fact",
          inputJson: {
            factId,
            key: updated.key,
            oldVersion: existing.version,
          },
          outputJson: {
            newVersion: updated.version,
            invalidatedDraftCount: invalidation.invalidatedDraftCount,
            approvalCreatedCount: invalidation.approvalCreatedCount,
          },
          startedAtMs: startedAt,
        },
        tx,
      );

      return { fact: updated, ...invalidation };
    });

    return {
      fact: {
        id: result.fact.id,
        category: result.fact.category,
        key: result.fact.key,
        value: result.fact.value,
        sourceUrl: result.fact.sourceUrl,
        version: result.fact.version,
        updatedAt: result.fact.updatedAt.toISOString(),
      },
      invalidatedDraftCount: result.invalidatedDraftCount,
      approvalCreatedCount: result.approvalCreatedCount,
    };
  }

  public async deleteFact(brandId: string, factId: string) {
    const startedAt = Date.now();
    const deleted = await this.txDbProvider().transaction(async (tx) => {
      // Must run before the delete, which clears the fact reference on the links.
      const heldDraftCount = await holdDraftsCitingDeletedFact(
        tx,
        brandId,
        factId,
      );
      const [removed] = await tx
        .delete(brandFacts)
        .where(and(eq(brandFacts.id, factId), eq(brandFacts.brandId, brandId)))
        .returning({
          id: brandFacts.id,
          key: brandFacts.key,
        });

      if (!removed) {
        return null;
      }

      await this.tracer.record(
        {
          brandId,
          runPrefix: "fact",
          toolName: "delete_brand_fact",
          inputJson: { factId },
          outputJson: { deletedKey: removed.key, heldDraftCount },
          startedAtMs: startedAt,
        },
        tx,
      );

      return removed;
    });

    if (!deleted) {
      throw new NotFoundError("Fakta tidak ditemukan.");
    }

    return { deletedFactId: deleted.id };
  }

  public async extractFromUrl(brandId: string, websiteUrl: string) {
    const startedAt = Date.now();
    const scraped = await this.scraperClient.scrapeBrandUrl({
      websiteUrl,
      brandId,
    });

    if (!scraped.outcome.ok) {
      throw new UnprocessableEntityError(
        scraped.outcome.skipReason ??
          "Situs tidak dapat diakses atau ditolak oleh kebijakan keamanan anti-SSRF.",
        { scraperSource: scraped.scraperSource },
      );
    }

    const extracted = await this.extractorAgent.run({
      sourceUrl: scraped.outcome.sourceUrl,
      title: scraped.outcome.title ?? websiteUrl,
      description: scraped.outcome.description ?? null,
      contactEmail: scraped.outcome.contactEmail ?? null,
      contactPhone: scraped.outcome.contactPhone ?? null,
      pageExcerpts: scraped.outcome.pageExcerpts ?? [],
    });

    await this.tracer.record({
      brandId,
      runPrefix: "url",
      toolName: "extract_brand_from_url",
      inputJson: {
        websiteUrl,
        scraperSource: scraped.scraperSource,
      },
      outputJson: {
        factsExtracted: extracted.facts.length,
        mode: extracted.mode,
        model: extracted.model,
      },
      startedAtMs: startedAt,
    });

    return {
      profile: extracted.profile,
      facts: extracted.facts,
      mode: extracted.mode,
      scraperSource: scraped.scraperSource,
      model: extracted.model,
    };
  }
}

export const defaultBrandHubService = new BrandHubService();
