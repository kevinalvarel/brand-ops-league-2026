"use client";

import { Download01Icon, Upload01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import type { ChangeEvent } from "react";
import type { UseFormReturn } from "react-hook-form";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { CsvImportInput } from "@/lib/validations/leads";

interface CsvSummary {
  importedCount: number;
  skippedDuplicates: number;
  invalidRows: Array<{ rowNumber: number; reason: string }>;
}

interface LeadsImportTabProps {
  form: UseFormReturn<CsvImportInput>;
  sampleCsv: string;
  csvSummary: CsvSummary | null;
  onDownloadSample: () => void;
  onFileChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onSubmit: (values: CsvImportInput) => void;
}

export function LeadsImportTab({
  form,
  sampleCsv,
  csvSummary,
  onDownloadSample,
  onFileChange,
  onSubmit,
}: LeadsImportTabProps) {
  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle>Impor Prospek dari CSV</CardTitle>
          <CardDescription>
            Unggah file CSV atau tempel datanya. Sistem otomatis mendeteksi
            duplikat email/telepon per brand dan menghitung skor ICP untuk
            setiap baris.
          </CardDescription>
        </div>
        <Button
          className="min-h-11 shrink-0 sm:min-h-9"
          onClick={onDownloadSample}
          size="sm"
          type="button"
          variant="outline"
        >
          <HugeiconsIcon aria-hidden="true" icon={Download01Icon} />
          <span>Unduh Contoh CSV</span>
        </Button>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-4"
          noValidate
          onSubmit={form.handleSubmit(onSubmit)}
        >
          <div className="space-y-1.5">
            <Label htmlFor="csv-file-input">Pilih file .csv</Label>
            <Input
              accept=".csv,text/csv"
              className="h-11 py-2 md:h-10"
              id="csv-file-input"
              onChange={onFileChange}
              type="file"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="csv-text-input">
              Atau tempel isi CSV (header: company_name, contact_email,
              contact_phone, source_url)
            </Label>
            <Textarea
              aria-invalid={Boolean(form.formState.errors.csvText)}
              className="min-h-40 font-mono text-xs"
              id="csv-text-input"
              placeholder={sampleCsv}
              {...form.register("csvText")}
            />
            {form.formState.errors.csvText ? (
              <p className="text-destructive text-xs">
                {form.formState.errors.csvText.message}
              </p>
            ) : null}
          </div>

          <div className="flex justify-end">
            <Button
              className="min-h-11 sm:min-h-9"
              disabled={form.formState.isSubmitting}
              size="sm"
              type="submit"
            >
              <HugeiconsIcon aria-hidden="true" icon={Upload01Icon} />
              <span>
                {form.formState.isSubmitting
                  ? "Mengimpor & Menilai..."
                  : "Impor & Deduplikasi CSV"}
              </span>
            </Button>
          </div>
        </form>

        {csvSummary ? (
          <div className="border-border mt-5 space-y-2 rounded-xl border p-4 text-xs">
            <p className="font-medium">
              Ringkasan Impor: {csvSummary.importedCount} masuk,{" "}
              {csvSummary.skippedDuplicates} duplikat dilewati,{" "}
              {csvSummary.invalidRows.length} baris tidak valid.
            </p>
            {csvSummary.invalidRows.length > 0 ? (
              <ul className="text-destructive space-y-1">
                {csvSummary.invalidRows.slice(0, 5).map((item) => (
                  <li key={item.rowNumber}>
                    Baris {item.rowNumber}: {item.reason}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

