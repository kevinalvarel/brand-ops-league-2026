import { isValidHttpUrl } from "@/lib/validations/onboarding";

export interface ParsedLeadCsvRow {
  rowNumber: number;
  companyName: string;
  contactEmail: string | null;
  contactPhone: string | null;
  sourceUrl: string | null;
}

export interface CsvParseResult {
  rows: ParsedLeadCsvRow[];
  skippedDuplicates: number;
  invalidRows: Array<{ rowNumber: number; reason: string }>;
}

const HEADER_ALIASES: Record<string, keyof Omit<ParsedLeadCsvRow, "rowNumber">> = {
  company: "companyName",
  company_name: "companyName",
  nama_perusahaan: "companyName",
  perusahaan: "companyName",
  name: "companyName",
  email: "contactEmail",
  contact_email: "contactEmail",
  email_bisnis: "contactEmail",
  phone: "contactPhone",
  contact_phone: "contactPhone",
  whatsapp: "contactPhone",
  telepon: "contactPhone",
  no_hp: "contactPhone",
  source_url: "sourceUrl",
  website: "sourceUrl",
  url: "sourceUrl",
  situs: "sourceUrl",
};

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function normalizePhoneDigits(phone: string | null | undefined): string {
  if (!phone) {
    return "";
  }
  return phone.replace(/\D/g, "");
}

export function normalizeEmailKey(email: string | null | undefined): string {
  return email ? email.trim().toLowerCase() : "";
}

export function parseLeadsCsv(
  csvText: string,
  existingContacts?: {
    emails?: string[];
    phones?: string[];
  }
): CsvParseResult {
  const rawLines = csvText
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (rawLines.length < 2) {
    return {
      rows: [],
      skippedDuplicates: 0,
      invalidRows: [
        {
          rowNumber: 1,
          reason:
            "CSV harus berisi baris header kolom dan minimal satu baris data prospek.",
        },
      ],
    };
  }

  const headerCells = splitCsvLine(rawLines[0]).map((h) =>
    h
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
  );

  const mappedColumns = headerCells.map((h) => HEADER_ALIASES[h] ?? null);
  if (!mappedColumns.includes("companyName")) {
    return {
      rows: [],
      skippedDuplicates: 0,
      invalidRows: [
        {
          rowNumber: 1,
          reason:
            "Header wajib menyertakan kolom nama perusahaan (company_name atau nama_perusahaan).",
        },
      ],
    };
  }

  const seenEmails = new Set(
    (existingContacts?.emails ?? [])
      .map((e) => normalizeEmailKey(e))
      .filter(Boolean)
  );
  const seenPhones = new Set(
    (existingContacts?.phones ?? [])
      .map((p) => normalizePhoneDigits(p))
      .filter((p) => p.length >= 6)
  );

  const rows: ParsedLeadCsvRow[] = [];
  const invalidRows: Array<{ rowNumber: number; reason: string }> = [];
  let skippedDuplicates = 0;

  for (let i = 1; i < rawLines.length; i += 1) {
    const rowNumber = i + 1;
    const cells = splitCsvLine(rawLines[i]);
    const record: Record<string, string> = {};

    mappedColumns.forEach((field, idx) => {
      if (field && cells[idx] !== undefined) {
        record[field] = cells[idx].trim();
      }
    });

    const companyName = record.companyName ?? "";
    if (companyName.length < 2) {
      invalidRows.push({
        rowNumber,
        reason: "Nama perusahaan kosong atau kurang dari 2 karakter.",
      });
      continue;
    }

    const rawEmail = record.contactEmail ? record.contactEmail.toLowerCase() : "";
    if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      invalidRows.push({
        rowNumber,
        reason: `Format email "${rawEmail}" tidak valid.`,
      });
      continue;
    }

    const rawPhone = record.contactPhone ?? "";
    const phoneDigits = normalizePhoneDigits(rawPhone);
    if (rawPhone && (phoneDigits.length < 8 || phoneDigits.length > 20)) {
      invalidRows.push({
        rowNumber,
        reason: `Nomor telepon "${rawPhone}" tidak valid (8 sampai 20 digit).`,
      });
      continue;
    }

    const rawUrl = record.sourceUrl ?? "";
    if (rawUrl && !isValidHttpUrl(rawUrl)) {
      invalidRows.push({
        rowNumber,
        reason: `URL sumber "${rawUrl}" harus diawali http:// atau https://.`,
      });
      continue;
    }

    if (
      (rawEmail && seenEmails.has(rawEmail)) ||
      (phoneDigits.length >= 6 && seenPhones.has(phoneDigits))
    ) {
      skippedDuplicates += 1;
      continue;
    }

    if (rawEmail) {
      seenEmails.add(rawEmail);
    }
    if (phoneDigits.length >= 6) {
      seenPhones.add(phoneDigits);
    }

    rows.push({
      rowNumber,
      companyName: companyName.slice(0, 120),
      contactEmail: rawEmail || null,
      contactPhone: rawPhone || null,
      sourceUrl: rawUrl || null,
    });
  }

  return { rows, skippedDuplicates, invalidRows };
}

export const SAMPLE_LEADS_CSV = [
  "company_name,contact_email,contact_phone,source_url",
  "PT Sumber Pangan Jaya,pengadaan@contoh-sumberpangan.invalid,+628110000201,https://contoh-sumberpangan.invalid",
  "CV Distribusi Sentosa,ops@contoh-sentosa.invalid,+628110000202,https://contoh-sentosa.invalid",
  "PT Kemasan Prima B2B,procurement@contoh-kemasanprima.invalid,+628110000203,https://contoh-kemasanprima.invalid",
].join("\n");

