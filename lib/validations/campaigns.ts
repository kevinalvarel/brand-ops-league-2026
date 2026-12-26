import { z } from "zod";

import { PRIMARY_CHANNEL_VALUES } from "./onboarding";

export const campaignBriefSchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(10, "Instruksi kampanye minimal 10 karakter.")
    .max(800, "Instruksi kampanye maksimal 800 karakter."),
  durationDays: z.enum(["7", "14", "30"]),
  targetIndustry: z
    .string()
    .trim()
    .min(2, "Target industri minimal 2 karakter.")
    .max(120, "Target industri maksimal 120 karakter."),
  channels: z
    .array(z.enum(PRIMARY_CHANNEL_VALUES))
    .min(1, "Pilih minimal satu kanal kampanye."),
});

export const campaignActionSchema = z.object({
  action: z.enum(["approve", "reject", "complete", "create_drafts"]),
  approvalId: z.uuid("ID persetujuan tidak valid.").optional(),
});

export type CampaignBriefInput = z.infer<typeof campaignBriefSchema>;
export type CampaignActionInput = z.infer<typeof campaignActionSchema>;

export interface CampaignContentOutlineItem {
  channel: "linkedin" | "instagram" | "x" | "whatsapp" | "email";
  title: string;
  caption: string;
  dayOffset: number;
}

export interface CampaignPlanJson {
  durationDays: number;
  targetIndustry: string;
  channels: string[];
  steps: string[];
  contentOutline: CampaignContentOutlineItem[];
  leadCriteria: string;
  citedFactIds: string[];
  plannerMode: "demo_rule_based" | "agent_gemini";
}

export interface PlannerFactInput {
  id: string;
  category: string;
  key: string;
  value: string;
  version: number;
}

/**
 * Generates a structured B2B campaign plan strictly grounded in Brand Hub facts.
 * Serves as a deterministic demo planner until the /agent Gemini service connects in Fase 2.
 */
export function buildDeterministicCampaignPlan(
  input: CampaignBriefInput,
  brand: {
    name: string;
    targetAudience: string | null;
  },
  facts: PlannerFactInput[]
): CampaignPlanJson {
  const durationDays = Number.parseInt(input.durationDays, 10) || 14;
  const offerFact =
    facts.find((f) => f.category === "layanan" || f.category === "produk") ??
    facts[0];
  const priceFact =
    facts.find((f) => f.category === "harga") ??
    facts.find((f) => f.id !== offerFact?.id);
  const hoursFact = facts.find((f) => f.category === "operasional");

  const citedFacts = [offerFact, priceFact, hoursFact].filter(
    (f): f is PlannerFactInput => Boolean(f)
  );

  const primaryChannel = input.channels[0] ?? "linkedin";
  const secondaryChannel = input.channels[1] ?? primaryChannel;

  const contentOutline: CampaignContentOutlineItem[] = [
    {
      channel: primaryChannel,
      title: `Pengenalan solusi untuk ${input.targetIndustry}`,
      caption: offerFact
        ? `${brand.name} membantu ${input.targetIndustry}: ${offerFact.value}`
        : `${brand.name} menyediakan layanan B2B terstruktur untuk kebutuhan ${input.targetIndustry}.`,
      dayOffset: 1,
    },
    {
      channel: secondaryChannel,
      title: priceFact
        ? `Rincian nilai & paket ${input.targetIndustry}`
        : `Edukasi operasional & jadwal layanan`,
      caption: priceFact
        ? `Informasi resmi ${brand.name}: ${priceFact.value}`
        : hoursFact
          ? `Layanan ${brand.name} tersedia: ${hoursFact.value}`
          : `Hubungi tim ${brand.name} untuk menjadwalkan peninjauan kebutuhan ${input.targetIndustry}.`,
      dayOffset: Math.min(durationDays, Math.ceil(durationDays / 2)),
    },
  ];

  const steps = [
    `Petakan prospek ${input.targetIndustry} melalui Impor CSV atau Ekstrak Situs di Lead Finder.`,
    `Susun ${contentOutline.length} draf konten untuk kanal ${input.channels.join(", ")} dengan rujukan fakta Brand Hub.`,
    "Jalankan Cek Klaim dan ajukan persetujuan manusia sebelum publikasi atau pengiriman outreach.",
    `Evaluasi respon percakapan Inbox dan atribusi klik /r/[code] di akhir hari ke-${durationDays}.`,
  ];

  return {
    durationDays,
    targetIndustry: input.targetIndustry,
    channels: input.channels,
    steps,
    contentOutline,
    leadCriteria:
      brand.targetAudience?.trim() ||
      `Perusahaan sektor ${input.targetIndustry} dengan kebutuhan layanan B2B rutin.`,
    citedFactIds: Array.from(new Set(citedFacts.map((f) => f.id))),
    plannerMode: "demo_rule_based",
  };
}

export function normalizeCampaignPlanJson(raw: unknown): CampaignPlanJson {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;
  const durationDays =
    typeof obj.durationDays === "number" ? obj.durationDays : 14;
  const targetIndustry =
    typeof obj.targetIndustry === "string" ? obj.targetIndustry : "B2B Umum";
  const channels = Array.isArray(obj.channels)
    ? obj.channels.filter((c): c is string => typeof c === "string")
    : ["linkedin"];
  const steps = Array.isArray(obj.steps)
    ? obj.steps.filter((s): s is string => typeof s === "string")
    : [];
  const contentOutline = Array.isArray(obj.contentOutline)
    ? obj.contentOutline.filter(
        (item): item is CampaignContentOutlineItem =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as Record<string, unknown>).caption === "string"
      )
    : [];
  const leadCriteria =
    typeof obj.leadCriteria === "string"
      ? obj.leadCriteria
      : `Target industri: ${targetIndustry}.`;
  const citedFactIds = Array.isArray(obj.citedFactIds)
    ? obj.citedFactIds.filter((id): id is string => typeof id === "string")
    : [];
  const plannerMode =
    obj.plannerMode === "agent_gemini" ? "agent_gemini" : "demo_rule_based";

  return {
    durationDays,
    targetIndustry,
    channels,
    steps,
    contentOutline,
    leadCriteria,
    citedFactIds,
    plannerMode,
  };
}

export function getCampaignStatusLabel(status: string): string {
  switch (status) {
    case "pending_approval":
      return "Menunggu Persetujuan";
    case "active":
      return "Aktif";
    case "completed":
      return "Selesai";
    case "rejected":
      return "Ditolak";
    default:
      return "Draf";
  }
}

