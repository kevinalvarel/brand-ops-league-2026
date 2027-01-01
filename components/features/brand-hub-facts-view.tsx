"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Add01Icon,
  Alert02Icon,
  CheckmarkCircle02Icon,
  Delete02Icon,
  PencilEdit01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { BrandFactRecord } from "@/lib/brand-hub/consistency";
import {
  createBrandFactSchema,
  type CreateBrandFactInput,
  updateBrandFactSchema,
  type UpdateBrandFactInput,
} from "@/lib/validations/brand";
import {
  FACT_CATEGORIES,
  FACT_CATEGORY_VALUES,
  type FactCategoryValue,
  getFactCategoryLabel,
} from "@/lib/validations/onboarding";

function resolveFactCategory(value: string): FactCategoryValue {
  if ((FACT_CATEGORY_VALUES as readonly string[]).includes(value)) {
    return value as FactCategoryValue;
  }
  return "faq";
}

function formatDateId(iso: string): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function BrandHubFactsView({
  brandId,
  initialFacts,
  defaultSourceUrl,
}: {
  brandId: string;
  initialFacts: BrandFactRecord[];
  defaultSourceUrl: string | null;
}) {
  const router = useRouter();
  const [facts, setFacts] = useState<BrandFactRecord[]>(initialFacts);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [editingFactId, setEditingFactId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BrandFactRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [statusMessage, setStatusMessage] = useState<{
    text: string;
    invalidationCount?: number;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const createForm = useForm<CreateBrandFactInput>({
    resolver: zodResolver(createBrandFactSchema),
    mode: "onTouched",
    reValidateMode: "onChange",
    defaultValues: {
      category: "faq",
      key: "",
      value: "",
      sourceUrl: defaultSourceUrl ?? "",
    },
  });

  const editForm = useForm<UpdateBrandFactInput>({
    resolver: zodResolver(updateBrandFactSchema),
    mode: "onTouched",
    reValidateMode: "onChange",
    defaultValues: {
      category: "faq",
      key: "",
      value: "",
      sourceUrl: "",
    },
  });

  const filteredFacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return facts.filter((fact) => {
      if (categoryFilter !== "all" && fact.category !== categoryFilter) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        fact.key.toLowerCase().includes(q) ||
        fact.value.toLowerCase().includes(q) ||
        fact.category.toLowerCase().includes(q)
      );
    });
  }, [facts, searchQuery, categoryFilter]);

  async function handleCreateFact(values: CreateBrandFactInput) {
    setActionError(null);
    setStatusMessage(null);
    try {
      const response = await fetch(`/api/brands/${brandId}/facts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        setActionError(data?.error ?? "Gagal menambah fakta baru.");
        return;
      }

      const data = (await response.json()) as { fact: BrandFactRecord };
      setFacts((prev) => [...prev, data.fact]);
      createForm.reset({
        category: values.category,
        key: "",
        value: "",
        sourceUrl: defaultSourceUrl ?? "",
      });
      setStatusMessage({
        text: `Fakta "${data.fact.key}" ditambahkan (v1).`,
      });
      router.refresh();
    } catch {
      setActionError("Koneksi terputus saat menambahkan fakta.");
    }
  }

  function startEditing(fact: BrandFactRecord) {
    setActionError(null);
    setStatusMessage(null);
    setEditingFactId(fact.id);
    editForm.reset({
      category: resolveFactCategory(fact.category),
      key: fact.key,
      value: fact.value,
      sourceUrl: fact.sourceUrl ?? "",
    });
  }

  async function handleUpdateFact(values: UpdateBrandFactInput) {
    if (!editingFactId) {
      return;
    }
    setActionError(null);
    setStatusMessage(null);

    try {
      const response = await fetch(
        `/api/brands/${brandId}/facts/${editingFactId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(values),
        }
      );

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        setActionError(data?.error ?? "Gagal memperbarui fakta.");
        return;
      }

      const data = (await response.json()) as {
        fact: BrandFactRecord;
        invalidatedDraftCount: number;
      };

      setFacts((prev) =>
        prev.map((item) =>
          item.id === editingFactId
            ? {
                ...data.fact,
                linkedDraftCount: item.linkedDraftCount ?? 0,
              }
            : item
        )
      );
      setEditingFactId(null);
      setStatusMessage({
        text:
          data.invalidatedDraftCount > 0
            ? `Fakta "${data.fact.key}" diperbarui ke v${data.fact.version}. ${data.invalidatedDraftCount} draf yang memakai fakta lama otomatis ditahan (on_hold) dan masuk antrean persetujuan.`
            : `Fakta "${data.fact.key}" diperbarui ke v${data.fact.version}.`,
        invalidationCount: data.invalidatedDraftCount,
      });
      router.refresh();
    } catch {
      setActionError("Koneksi terputus saat memperbarui fakta.");
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) {
      return;
    }
    setDeleting(true);
    setActionError(null);
    setStatusMessage(null);

    try {
      const response = await fetch(
        `/api/brands/${brandId}/facts/${deleteTarget.id}`,
        { method: "DELETE" }
      );

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        setActionError(data?.error ?? "Gagal menghapus fakta.");
        return;
      }

      const deletedKey = deleteTarget.key;
      setFacts((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      if (editingFactId === deleteTarget.id) {
        setEditingFactId(null);
      }
      setDeleteTarget(null);
      setStatusMessage({ text: `Fakta "${deletedKey}" dihapus.` });
      router.refresh();
    } catch {
      setActionError("Koneksi terputus saat menghapus fakta.");
    } finally {
      setDeleting(false);
    }
  }

  const categoryFilterItems = [
    { value: "all", label: `Semua kategori (${facts.length})` },
    ...FACT_CATEGORIES.map((category) => ({
      value: category.value,
      label: category.label,
    })),
  ];
  const factCategoryItems = FACT_CATEGORIES.map((category) => ({
    value: category.value,
    label: category.label,
  }));

  return (
    <div className="space-y-6">
      <div aria-live="polite" className="space-y-2">
        {statusMessage ? (
          <div
            className="border-border bg-muted/50 flex flex-col gap-2 rounded-xl border p-3.5 text-sm sm:flex-row sm:items-center sm:justify-between"
            role="status"
          >
            <div className="flex items-start gap-2.5">
              <HugeiconsIcon
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0"
                icon={
                  statusMessage.invalidationCount
                    ? Alert02Icon
                    : CheckmarkCircle02Icon
                }
              />
              <span>{statusMessage.text}</span>
            </div>
            {statusMessage.invalidationCount ? (
              <Button
                className="min-h-9 shrink-0"
                nativeButton={false}
                render={<Link href="/approvals" />}
                size="sm"
                variant="outline"
              >
                Lihat Persetujuan
              </Button>
            ) : null}
          </div>
        ) : null}

        {actionError ? (
          <div
            className="border-destructive/30 bg-destructive/10 text-destructive flex items-start gap-2 rounded-lg border p-3 text-sm"
            role="alert"
          >
            <HugeiconsIcon
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0"
              icon={Alert02Icon}
            />
            <span>{actionError}</span>
          </div>
        ) : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.35fr_0.65fr]">
        <div className="space-y-4">
          <search className="flex flex-col gap-3 sm:flex-row">
            <div className="flex-1">
              <Label className="sr-only" htmlFor="facts-search">
                Cari fakta berdasarkan kunci atau isi
              </Label>
              <Input
                className="h-11 md:h-10"
                id="facts-search"
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Cari fakta (contoh: harga, sla, garansi)..."
                type="search"
                value={searchQuery}
              />
            </div>
            <div className="sm:w-48">
              <Label className="sr-only" htmlFor="facts-category-filter">
                Filter kategori fakta
              </Label>
              <Select
                items={categoryFilterItems}
                onValueChange={(value) => {
                  if (value !== null) {
                    setCategoryFilter(value);
                  }
                }}
                value={categoryFilter}
              >
                <SelectTrigger id="facts-category-filter">
                  <SelectValue placeholder="Semua kategori" />
                </SelectTrigger>
                <SelectContent>
                  {categoryFilterItems.map((category) => (
                    <SelectItem key={category.value} value={category.value}>
                      {category.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </search>

          {facts.length === 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Belum Ada Fakta Tercatat</CardTitle>
                <CardDescription>
                  Tambahkan fakta produk, harga, SLA, atau FAQ perusahaan di
                  formulir sebelah agar setiap klaim konten dapat diverifikasi.
                </CardDescription>
              </CardHeader>
            </Card>
          ) : filteredFacts.length === 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Tidak Ada Fakta yang Cocok</CardTitle>
                <CardDescription>
                  Tidak ditemukan fakta untuk pencarian &ldquo;{searchQuery}&rdquo;.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button
                  className="min-h-11 sm:min-h-9"
                  onClick={() => {
                    setSearchQuery("");
                    setCategoryFilter("all");
                  }}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  Tampilkan Semua Fakta
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {filteredFacts.map((fact) => {
                const isEditing = editingFactId === fact.id;
                const linkedCount = fact.linkedDraftCount ?? 0;

                return (
                  <Card key={fact.id}>
                    <CardContent className="space-y-3 pt-4">
                      {isEditing ? (
                        <form
                          className="space-y-4"
                          noValidate
                          onSubmit={editForm.handleSubmit(handleUpdateFact)}
                        >
                          <div className="grid gap-3 sm:grid-cols-2">
                            <div className="space-y-1.5">
                              <Label htmlFor={`edit-cat-${fact.id}`}>
                                Kategori
                              </Label>
                              <Controller
                                control={editForm.control}
                                name="category"
                                render={({ field }) => (
                                  <Select
                                    items={factCategoryItems}
                                    onValueChange={(value) => {
                                      if (value !== null) {
                                        field.onChange(value);
                                      }
                                    }}
                                    value={field.value}
                                  >
                                    <SelectTrigger id={`edit-cat-${fact.id}`}>
                                      <SelectValue placeholder="Pilih kategori" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {FACT_CATEGORIES.map((cat) => (
                                        <SelectItem
                                          key={cat.value}
                                          value={cat.value}
                                        >
                                          {cat.label}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                )}
                              />
                            </div>
                            <div className="space-y-1.5">
                              <Label htmlFor={`edit-key-${fact.id}`}>
                                Kunci fakta
                              </Label>
                              <Input
                                aria-invalid={Boolean(
                                  editForm.formState.errors.key
                                )}
                                className="h-11 font-mono md:h-10"
                                id={`edit-key-${fact.id}`}
                                {...editForm.register("key")}
                              />
                              {editForm.formState.errors.key ? (
                                <p className="text-destructive text-xs">
                                  {editForm.formState.errors.key.message}
                                </p>
                              ) : null}
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <Label htmlFor={`edit-val-${fact.id}`}>
                              Isi fakta
                            </Label>
                            <Textarea
                              aria-invalid={Boolean(
                                editForm.formState.errors.value
                              )}
                              id={`edit-val-${fact.id}`}
                              {...editForm.register("value")}
                            />
                            {editForm.formState.errors.value ? (
                              <p className="text-destructive text-xs">
                                {editForm.formState.errors.value.message}
                              </p>
                            ) : null}
                          </div>

                          <div className="space-y-1.5">
                            <Label htmlFor={`edit-url-${fact.id}`}>
                              URL sumber (opsional)
                            </Label>
                            <Input
                              aria-invalid={Boolean(
                                editForm.formState.errors.sourceUrl
                              )}
                              autoCapitalize="none"
                              autoCorrect="off"
                              className="h-11 md:h-10"
                              id={`edit-url-${fact.id}`}
                              spellCheck={false}
                              type="url"
                              {...editForm.register("sourceUrl")}
                            />
                            {editForm.formState.errors.sourceUrl ? (
                              <p className="text-destructive text-xs">
                                {editForm.formState.errors.sourceUrl.message}
                              </p>
                            ) : null}
                          </div>

                          {linkedCount > 0 ? (
                            <p className="text-muted-foreground text-xs">
                              Mengubah nilai fakta ini akan menaikkan versi ke{" "}
                              <code className="font-mono">
                                v{fact.version + 1}
                              </code>{" "}
                              dan otomatis menahan {linkedCount} draf konten
                              yang merujuk versi lama.
                            </p>
                          ) : null}

                          <div className="flex flex-wrap justify-end gap-2">
                            <Button
                              className="min-h-11 sm:min-h-9"
                              disabled={editForm.formState.isSubmitting}
                              onClick={() => setEditingFactId(null)}
                              size="sm"
                              type="button"
                              variant="outline"
                            >
                              Batal
                            </Button>
                            <Button
                              className="min-h-11 sm:min-h-9"
                              disabled={editForm.formState.isSubmitting}
                              size="sm"
                              type="submit"
                            >
                              {editForm.formState.isSubmitting
                                ? "Menyimpan..."
                                : "Simpan Versi Baru"}
                            </Button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant="secondary">
                                {getFactCategoryLabel(fact.category)}
                              </Badge>
                              <code className="text-xs font-medium">
                                {fact.key}
                              </code>
                              <Badge variant="outline">v{fact.version}</Badge>
                              {linkedCount > 0 ? (
                                <Badge variant="outline">
                                  Dipakai {linkedCount} draf
                                </Badge>
                              ) : null}
                            </div>

                            <div className="flex items-center gap-1">
                              <Button
                                aria-label={`Sunting fakta ${fact.key}`}
                                className="min-h-11 min-w-11 sm:min-h-8 sm:min-w-8"
                                onClick={() => startEditing(fact)}
                                size="icon-sm"
                                type="button"
                                variant="ghost"
                              >
                                <HugeiconsIcon
                                  aria-hidden="true"
                                  icon={PencilEdit01Icon}
                                />
                              </Button>
                              <Button
                                aria-label={`Hapus fakta ${fact.key}`}
                                className="min-h-11 min-w-11 sm:min-h-8 sm:min-w-8"
                                onClick={() => setDeleteTarget(fact)}
                                size="icon-sm"
                                type="button"
                                variant="ghost"
                              >
                                <HugeiconsIcon
                                  aria-hidden="true"
                                  icon={Delete02Icon}
                                />
                              </Button>
                            </div>
                          </div>

                          <p className="text-sm leading-relaxed">
                            {fact.value}
                          </p>

                          <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="truncate font-mono">
                              {fact.sourceUrl
                                ? `Sumber: ${fact.sourceUrl}`
                                : "Tanpa URL sumber"}
                            </span>
                            <span className="shrink-0">
                              Diperbarui {formatDateId(fact.updatedAt)}
                            </span>
                          </div>
                        </>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Tambah Fakta Baru</CardTitle>
            <CardDescription>
              Setiap fakta baru dimulai dari versi <code className="font-mono">v1</code>{" "}
              dan langsung menjadi rujukan Cek Klaim.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              noValidate
              onSubmit={createForm.handleSubmit(handleCreateFact)}
            >
              <div className="space-y-1.5">
                <Label htmlFor="new-fact-category">Kategori</Label>
                <Controller
                  control={createForm.control}
                  name="category"
                  render={({ field }) => (
                    <Select
                      items={factCategoryItems}
                      onValueChange={(value) => {
                        if (value !== null) {
                          field.onChange(value);
                        }
                      }}
                      value={field.value}
                    >
                      <SelectTrigger id="new-fact-category">
                        <SelectValue placeholder="Pilih kategori" />
                      </SelectTrigger>
                      <SelectContent>
                        {FACT_CATEGORIES.map((category) => (
                          <SelectItem
                            key={category.value}
                            value={category.value}
                          >
                            {category.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="new-fact-key">Kunci fakta</Label>
                <Input
                  aria-invalid={Boolean(createForm.formState.errors.key)}
                  className="h-11 font-mono md:h-10"
                  id="new-fact-key"
                  placeholder="mis. garansi_pengiriman"
                  {...createForm.register("key")}
                />
                {createForm.formState.errors.key ? (
                  <p className="text-destructive text-xs">
                    {createForm.formState.errors.key.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="new-fact-value">Isi fakta terverifikasi</Label>
                <Textarea
                  aria-invalid={Boolean(createForm.formState.errors.value)}
                  id="new-fact-value"
                  placeholder="Tulis angka, syarat, atau jawaban FAQ yang resmi."
                  {...createForm.register("value")}
                />
                {createForm.formState.errors.value ? (
                  <p className="text-destructive text-xs">
                    {createForm.formState.errors.value.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="new-fact-source">URL sumber (opsional)</Label>
                <Input
                  aria-invalid={Boolean(createForm.formState.errors.sourceUrl)}
                  autoCapitalize="none"
                  autoCorrect="off"
                  className="h-11 md:h-10"
                  id="new-fact-source"
                  placeholder="https://perusahaan.id/layanan"
                  spellCheck={false}
                  type="url"
                  {...createForm.register("sourceUrl")}
                />
                {createForm.formState.errors.sourceUrl ? (
                  <p className="text-destructive text-xs">
                    {createForm.formState.errors.sourceUrl.message}
                  </p>
                ) : null}
              </div>

              <Button
                className="min-h-11 w-full sm:min-h-9"
                disabled={createForm.formState.isSubmitting}
                type="submit"
              >
                <HugeiconsIcon aria-hidden="true" icon={Add01Icon} />
                <span>
                  {createForm.formState.isSubmitting
                    ? "Menyimpan..."
                    : "Simpan Fakta"}
                </span>
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <AlertDialog
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setDeleteTarget(null);
          }
        }}
        open={Boolean(deleteTarget)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Hapus fakta {deleteTarget?.key}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Fakta yang dihapus tidak lagi tersedia untuk verifikasi klaim.
              Tindakan ini tidak dapat dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Batal</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={handleConfirmDelete}
              type="button"
              variant="destructive"
            >
              {deleting ? "Menghapus..." : "Hapus Fakta"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

