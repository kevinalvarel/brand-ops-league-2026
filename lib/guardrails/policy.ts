import { computeWhatsappWindow } from "@/lib/validations/inbox";

export interface GuardrailDecision {
  allowed: boolean;
  reason?: string;
}

export function evaluateCrisisLock(automationPaused: boolean): GuardrailDecision {
  if (automationPaused) {
    return {
      allowed: false,
      reason:
        "Crisis Lock aktif: Tombol Krisis sedang menahan seluruh eksekusi otomatisasi.",
    };
  }
  return { allowed: true };
}

export function evaluateClaimLock(claimStatus: string): GuardrailDecision {
  if (claimStatus !== "bersumber") {
    return {
      allowed: false,
      reason:
        "Claim Lock aktif: konten masih memiliki klaim kedaluwarsa atau tanpa sumber.",
    };
  }
  return { allowed: true };
}

export function evaluateOptOutLock(optOut: boolean): GuardrailDecision {
  if (optOut) {
    return {
      allowed: false,
      reason:
        "Opt-out Lock aktif: kontak memilih berhenti menerima pesan dan tidak boleh dihubungi.",
    };
  }
  return { allowed: true };
}

export interface WhatsappReplyPolicyResult {
  allowed: boolean;
  mode: "freeform_24h" | "approved_template" | "blocked";
  remainingHours: number;
  reason?: string;
}

export function evaluateWhatsappReplyPolicy(params: {
  lastInboundAt: Date | string | null;
  templateName?: string | null;
  now?: Date;
}): WhatsappReplyPolicyResult {
  const windowStatus = computeWhatsappWindow(
    params.lastInboundAt,
    params.now ?? new Date(),
  );

  if (windowStatus.active) {
    return {
      allowed: true,
      mode: "freeform_24h",
      remainingHours: windowStatus.remainingHours,
    };
  }

  if (params.templateName && params.templateName.trim().length > 0) {
    return {
      allowed: true,
      mode: "approved_template",
      remainingHours: 0,
    };
  }

  return {
    allowed: false,
    mode: "blocked",
    remainingHours: 0,
    reason:
      "Jendela balasan bebas 24 jam WhatsApp Business sudah berakhir. Pilih template pesan resmi yang disetujui untuk mengirim balasan lanjutan.",
  };
}

export interface PublishRetryPolicyResult {
  allowed: boolean;
  reason?: string;
  waitSeconds: number;
  nextBackoffMs: number;
}

export function evaluatePublishRetryPolicy(params: {
  status: string;
  retryCount: number;
  lastUpdatedAt: Date | string;
  maxRetries?: number;
  baseDelayMs?: number;
  now?: Date;
}): PublishRetryPolicyResult {
  const maxRetries = params.maxRetries ?? 3;
  const baseDelayMs = params.baseDelayMs ?? 15_000;
  const nowMs = (params.now ?? new Date()).getTime();
  const updatedMs =
    typeof params.lastUpdatedAt === "string"
      ? new Date(params.lastUpdatedAt).getTime()
      : params.lastUpdatedAt.getTime();

  if (params.status === "published") {
    return {
      allowed: true,
      waitSeconds: 0,
      nextBackoffMs: 0,
    };
  }

  if (params.retryCount >= maxRetries) {
    return {
      allowed: false,
      reason: `Batas maksimum percobaan ulang (${maxRetries} kali) sudah tercapai.`,
      waitSeconds: 0,
      nextBackoffMs: 0,
    };
  }

  if (params.status === "failed" && params.retryCount > 0) {
    const requiredBackoffMs = baseDelayMs * 2 ** (params.retryCount - 1);
    const elapsedMs = Math.max(0, nowMs - updatedMs);
    if (elapsedMs < requiredBackoffMs) {
      const waitSeconds = Math.max(
        1,
        Math.ceil((requiredBackoffMs - elapsedMs) / 1000),
      );
      return {
        allowed: false,
        reason: `Jeda exponential backoff aktif. Tunggu ${waitSeconds} detik sebelum mencoba ulang.`,
        waitSeconds,
        nextBackoffMs: requiredBackoffMs,
      };
    }
  }

  const nextBackoffMs = baseDelayMs * 2 ** params.retryCount;
  return {
    allowed: true,
    waitSeconds: 0,
    nextBackoffMs,
  };
}

export interface MediaJobProgress {
  jobId: string;
  status: "queued" | "processing" | "completed";
  progress: number;
  mode: "demo_simulation";
  message: string;
}

export function computeMediaJobProgress(params: {
  jobId: string;
  createdAt: Date | string;
  now?: Date;
}): MediaJobProgress {
  const nowMs = (params.now ?? new Date()).getTime();
  const createdMs =
    typeof params.createdAt === "string"
      ? new Date(params.createdAt).getTime()
      : params.createdAt.getTime();
  const elapsedMs = Math.max(0, nowMs - createdMs);

  if (elapsedMs < 2000) {
    return {
      jobId: params.jobId,
      status: "queued",
      progress: 25,
      mode: "demo_simulation",
      message: "Job aset gambar berada dalam antrean simulasi.",
    };
  }

  if (elapsedMs < 5000) {
    return {
      jobId: params.jobId,
      status: "processing",
      progress: 65,
      mode: "demo_simulation",
      message: "Menyiapkan pratinjau aset gambar (simulasi Fase 1).",
    };
  }

  return {
    jobId: params.jobId,
    status: "completed",
    progress: 100,
    mode: "demo_simulation",
    message:
      "Simulasi antrean selesai. Pipeline generasi gambar nyata dijalankan oleh worker /agent pada Fase 2.",
  };
}

