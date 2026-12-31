"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type FieldErrors = Record<string, string[] | undefined>;

export function InquiryForm({
  code,
  brandName,
}: {
  code: string;
  brandName: string;
}) {
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setState("sending");
    setError(null);
    setFieldErrors({});
    try {
      const response = await fetch("/api/public/inquiry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          name: form.get("name"),
          email: form.get("email"),
          phone: form.get("phone"),
          message: form.get("message"),
          consent: form.get("consent") === "on",
          company_url: form.get("company_url"),
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        error?: string;
        fieldErrors?: FieldErrors;
      } | null;
      if (!response.ok) {
        setError(data?.error ?? "Pesan belum terkirim. Coba lagi.");
        setFieldErrors(data?.fieldErrors ?? {});
        setState("idle");
        return;
      }
      setState("sent");
    } catch {
      setError("Koneksi terputus. Coba lagi.");
      setState("idle");
    }
  }

  if (state === "sent") {
    return (
      <p className="border-border bg-muted/40 rounded-lg border p-4 text-sm" role="status">
        Pesan Anda sudah diterima. Tim {brandName} akan membalas lewat kontak
        yang Anda isi.
      </p>
    );
  }

  const field = (
    name: string,
    label: string,
    control: React.ReactNode,
    hint?: string,
  ) => (
    <div className="space-y-1.5">
      <Label htmlFor={`inquiry-${name}`}>{label}</Label>
      {control}
      {hint ? <p className="text-muted-foreground text-xs">{hint}</p> : null}
      {fieldErrors[name]?.[0] ? (
        <p className="text-destructive text-xs" role="alert">
          {fieldErrors[name]?.[0]}
        </p>
      ) : null}
    </div>
  );

  return (
    <form className="space-y-4" noValidate onSubmit={handleSubmit}>
      {field(
        "name",
        "Nama atau perusahaan",
        <Input
          autoComplete="organization"
          className="h-11"
          id="inquiry-name"
          name="name"
          required
        />,
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {field(
          "email",
          "Email",
          <Input
            autoComplete="email"
            className="h-11"
            id="inquiry-email"
            name="email"
            type="email"
          />,
        )}
        {field(
          "phone",
          "Nomor WhatsApp",
          <Input
            autoComplete="tel"
            className="h-11"
            id="inquiry-phone"
            name="phone"
            type="tel"
          />,
        )}
      </div>
      <p className="text-muted-foreground text-xs">
        Isi salah satu: email atau nomor WhatsApp.
      </p>
      {field(
        "message",
        "Kebutuhan Anda",
        <Textarea id="inquiry-message" name="message" required rows={4} />,
      )}
      <div aria-hidden="true" className="hidden">
        <label htmlFor="inquiry-company-url">Kosongkan</label>
        <input
          autoComplete="off"
          id="inquiry-company-url"
          name="company_url"
          tabIndex={-1}
        />
      </div>
      <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm">
        <input className="mt-1 size-4" name="consent" type="checkbox" />
        <span>
          Saya setuju {brandName} menyimpan data ini dan menghubungi saya terkait
          kebutuhan di atas.
        </span>
      </label>
      {fieldErrors.consent?.[0] ? (
        <p className="text-destructive text-xs" role="alert">
          {fieldErrors.consent[0]}
        </p>
      ) : null}
      {error ? (
        <p className="text-destructive text-sm" role="alert">
          {error}
        </p>
      ) : null}
      <Button className="min-h-11 w-full" disabled={state === "sending"} type="submit">
        {state === "sending" ? "Mengirim..." : "Kirim pesan"}
      </Button>
    </form>
  );
}
