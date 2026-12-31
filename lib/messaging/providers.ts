import type { WhatsappProfileFields } from "@/lib/brand-hub/consistency";

export interface SendResult {
  ok: boolean;
  externalId?: string;
  error?: string;
}

const GRAPH_URL = "https://graph.facebook.com/v25.0";

async function postJson(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  service: string,
): Promise<{ ok: true; data: unknown } | { ok: false; error: string }> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    const data = (await response.json().catch(() => null)) as {
      error?: { message?: string } | string;
      message?: string;
    } | null;
    if (!response.ok) {
      const detail =
        typeof data?.error === "object" ? data.error.message : data?.message;
      return {
        ok: false,
        error: `${service} menolak permintaan (HTTP ${response.status})${detail ? `: ${detail.slice(0, 200)}` : ""}.`,
      };
    }
    return { ok: true, data };
  } catch {
    return { ok: false, error: `Koneksi ke ${service} gagal. Coba lagi.` };
  }
}

/** WhatsApp Cloud API: free-form text, or an approved template when `templateName` is set. */
export async function sendWhatsapp(params: {
  phoneNumberId: string;
  accessToken: string;
  to: string;
  body: string;
  templateName?: string | null;
}): Promise<SendResult> {
  const content = params.templateName
    ? {
        type: "template",
        template: { name: params.templateName, language: { code: "id" } },
      }
    : { type: "text", text: { preview_url: false, body: params.body } };

  const result = await postJson(
    `${GRAPH_URL}/${encodeURIComponent(params.phoneNumberId)}/messages`,
    { Authorization: `Bearer ${params.accessToken}` },
    {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: params.to.replace(/\D/g, ""),
      ...content,
    },
    "WhatsApp",
  );
  if (!result.ok) return result;
  const data = result.data as { messages?: Array<{ id?: string }> } | null;
  return { ok: true, externalId: data?.messages?.[0]?.id };
}

export async function getWhatsappProfile(params: {
  phoneNumberId: string;
  accessToken: string;
}): Promise<
  { ok: true; profile: WhatsappProfileFields } | { ok: false; error: string }
> {
  try {
    const response = await fetch(
      `${GRAPH_URL}/${encodeURIComponent(params.phoneNumberId)}/whatsapp_business_profile?fields=about,address,description,email,websites`,
      {
        headers: { Authorization: `Bearer ${params.accessToken}` },
        signal: AbortSignal.timeout(10_000),
      },
    );
    const json = (await response.json().catch(() => null)) as {
      data?: Array<Partial<WhatsappProfileFields>>;
    } | null;
    if (!response.ok) {
      return {
        ok: false,
        error: `Profil WhatsApp tidak bisa dibaca (HTTP ${response.status}).`,
      };
    }
    const profile = json?.data?.[0] ?? {};
    return {
      ok: true,
      profile: {
        about: profile.about ?? "",
        description: profile.description ?? "",
        email: profile.email ?? "",
        address: profile.address ?? "",
        websites: profile.websites ?? [],
      },
    };
  } catch {
    return { ok: false, error: "Koneksi ke WhatsApp gagal. Coba lagi." };
  }
}

/** Empty fields are left out so they do not overwrite what the profile already has. */
export async function updateWhatsappProfile(params: {
  phoneNumberId: string;
  accessToken: string;
  profile: WhatsappProfileFields;
}): Promise<SendResult> {
  const fields = Object.fromEntries(
    Object.entries(params.profile).filter(([, value]) => value.length > 0),
  );
  const result = await postJson(
    `${GRAPH_URL}/${encodeURIComponent(params.phoneNumberId)}/whatsapp_business_profile`,
    { Authorization: `Bearer ${params.accessToken}` },
    { messaging_product: "whatsapp", ...fields },
    "WhatsApp",
  );
  return result.ok ? { ok: true } : result;
}

export async function sendEmail(params: {
  apiKey: string;
  from: string;
  to: string;
  subject: string;
  text: string;
  idempotencyKey: string;
}): Promise<SendResult> {
  const result = await postJson(
    "https://api.resend.com/emails",
    {
      Authorization: `Bearer ${params.apiKey}`,
      "Idempotency-Key": params.idempotencyKey,
    },
    {
      from: params.from,
      to: [params.to],
      subject: params.subject,
      text: params.text,
    },
    "Layanan email",
  );
  if (!result.ok) return result;
  return { ok: true, externalId: (result.data as { id?: string } | null)?.id };
}
