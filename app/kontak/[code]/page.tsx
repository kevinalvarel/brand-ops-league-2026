import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { InquiryForm } from "@/components/features/kontak/inquiry-form";
import { Skeleton } from "@/components/ui/skeleton";
import { getDb } from "@/db";
import { attributionLinks, brands, contentDrafts } from "@/db/schema";

export const metadata: Metadata = { title: "Hubungi kami" };

async function ContactContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ code: string }>;
}) {
  const { code } = await paramsPromise;
  const [row] = await getDb()
    .select({
      name: brands.name,
      bio: brands.bio,
      email: brands.businessEmail,
      phone: brands.businessPhone,
      website: brands.websiteUrl,
      caption: contentDrafts.caption,
    })
    .from(attributionLinks)
    .innerJoin(brands, eq(attributionLinks.brandId, brands.id))
    .leftJoin(contentDrafts, eq(attributionLinks.draftId, contentDrafts.id))
    .where(eq(attributionLinks.code, code))
    .limit(1);

  if (!row) {
    notFound();
  }

  // The ref code in the prefilled text is what ties the chat back to the content.
  const prefill = encodeURIComponent(
    `Halo ${row.name}, saya ingin bertanya. ref:${code}`,
  );
  const phoneDigits = row.phone?.replace(/\D/g, "");
  // Synthetic demo domains never resolve, so they are not offered as links.
  const website =
    row.website && !row.website.includes(".invalid") ? row.website : null;

  return (
    <>
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight text-balance">
          Hubungi {row.name}
        </h1>
        {row.bio ? (
          <p className="text-muted-foreground text-sm">{row.bio}</p>
        ) : null}
      </header>

      {row.caption ? (
        <figure className="space-y-1">
          <blockquote className="text-sm leading-relaxed whitespace-pre-wrap">
            {row.caption}
          </blockquote>
          <figcaption className="text-muted-foreground text-xs">
            Konten yang Anda buka
          </figcaption>
        </figure>
      ) : null}

      <InquiryForm brandName={row.name} code={code} />

      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {phoneDigits ? (
          <li>
            <a
              className="inline-flex min-h-11 items-center underline underline-offset-4"
              href={`https://wa.me/${phoneDigits}?text=${prefill}`}
            >
              Chat lewat WhatsApp
            </a>
          </li>
        ) : null}
        {row.email ? (
          <li>
            <a
              className="inline-flex min-h-11 items-center underline underline-offset-4"
              href={`mailto:${row.email}?subject=${encodeURIComponent(`Pertanyaan ref:${code}`)}`}
            >
              Kirim email
            </a>
          </li>
        ) : null}
        {website ? (
          <li>
            <a
              className="inline-flex min-h-11 items-center underline underline-offset-4"
              href={website}
              rel="noopener noreferrer"
            >
              Situs perusahaan
            </a>
          </li>
        ) : null}
      </ul>
    </>
  );
}

export default function ContactPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 py-8 sm:py-12">
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <ContactContent paramsPromise={params} />
      </Suspense>
    </main>
  );
}
