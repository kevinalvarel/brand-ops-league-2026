"use client";

import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { InboxFollowUp, InboxThreadItem } from "@/lib/inbox/queries";

const STATUS_LABELS: Record<InboxFollowUp["status"], string> = {
  scheduled: "Terjadwal",
  sending: "Sedang dikirim",
  sent: "Terkirim",
  cancelled: "Dibatalkan",
  failed: "Gagal",
};

const formatWib = (iso: string) =>
  `${new Date(iso).toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  })} WIB`;

export function FollowUpPanel({
  thread,
  busy,
  onAction,
}: {
  thread: InboxThreadItem;
  busy: boolean;
  onAction: (
    payload: Record<string, unknown>,
    notice: string,
  ) => Promise<boolean | undefined>;
}) {
  const [body, setBody] = useState("");
  const [sendAt, setSendAt] = useState("");
  const [template, setTemplate] = useState("");
  const waiting = thread.followUps.filter(
    (item) => item.status === "scheduled",
  ).length;

  async function schedule(event: React.FormEvent) {
    event.preventDefault();
    const scheduled = await onAction(
      {
        action: "schedule_follow_up",
        body: body.trim(),
        sendAt: new Date(sendAt).toISOString(),
        templateName: template.trim() || undefined,
      },
      "Follow-up dijadwalkan.",
    );
    if (scheduled) {
      setBody("");
      setSendAt("");
    }
  }

  return (
    <details className="border-border rounded-xl border">
      <summary className="focus-visible:ring-ring flex min-h-11 cursor-pointer items-center rounded-xl px-4 text-sm font-medium outline-none focus-visible:ring-2">
        Follow-up terjadwal{waiting > 0 ? ` (${waiting} menunggu)` : ""}
      </summary>
      <div className="space-y-4 px-4 pb-4">
        {thread.followUps.length === 0 ? (
          <p className="text-muted-foreground text-xs">
            Belum ada follow-up untuk percakapan ini.
          </p>
        ) : (
          <ul className="divide-border divide-y">
            {thread.followUps.map((item) => (
              <li className="space-y-1.5 py-2.5" key={item.id}>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge
                    variant={
                      item.status === "failed" ? "destructive" : "outline"
                    }
                  >
                    {STATUS_LABELS[item.status]}
                  </Badge>
                  <span className="text-muted-foreground">
                    {formatWib(item.sendAt)}
                  </span>
                </div>
                <p className="text-sm break-words whitespace-pre-wrap">
                  {item.body}
                </p>
                {item.note ? (
                  <p className="text-muted-foreground text-xs">{item.note}</p>
                ) : null}
                {item.status === "scheduled" ? (
                  <Button
                    className="min-h-11 sm:min-h-8"
                    disabled={busy}
                    onClick={() =>
                      void onAction(
                        { action: "cancel_follow_up", followUpId: item.id },
                        "Follow-up dibatalkan.",
                      )
                    }
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    Batalkan follow-up
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {thread.optOut ? (
          <p className="text-muted-foreground text-xs">
            Kontak opt-out tidak bisa dijadwalkan.
          </p>
        ) : (
          <form
            className="space-y-3"
            onSubmit={(event) => void schedule(event)}
          >
            <div className="space-y-1.5">
              <Label htmlFor="follow-up-body">Pesan follow-up</Label>
              <Textarea
                className="min-h-20"
                id="follow-up-body"
                maxLength={2000}
                minLength={2}
                onChange={(event) => setBody(event.target.value)}
                required
                value={body}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="follow-up-time">Waktu kirim</Label>
              <Input
                className="h-11 md:h-9"
                id="follow-up-time"
                onChange={(event) => setSendAt(event.target.value)}
                required
                type="datetime-local"
                value={sendAt}
              />
            </div>
            {thread.channel === "whatsapp" ? (
              <div className="space-y-1.5">
                <Label htmlFor="follow-up-template">
                  Template WhatsApp (wajib bila di luar 24 jam)
                </Label>
                <Input
                  className="h-11 md:h-9"
                  id="follow-up-template"
                  maxLength={100}
                  onChange={(event) => setTemplate(event.target.value)}
                  value={template}
                />
              </div>
            ) : null}
            <Button
              className="min-h-11 sm:min-h-9"
              disabled={busy}
              size="sm"
              type="submit"
            >
              Jadwalkan follow-up
            </Button>
            <p className="text-muted-foreground text-xs">
              Dikirim otomatis setelah waktunya tiba. Batal bila pelanggan
              membalas atau opt-out, dan ditahan selama Tombol Krisis aktif.
            </p>
          </form>
        )}
      </div>
    </details>
  );
}
