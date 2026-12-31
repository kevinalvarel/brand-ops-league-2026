import { cn } from "@/lib/utils";
import { getChannelDisplayLabel } from "@/lib/validations/content";

// Published platform limits for a single post or message.
const CHARACTER_LIMITS: Record<string, number> = {
  linkedin: 3000,
  instagram: 2200,
  x: 280,
  whatsapp: 4096,
};

/** Approximates how one draft reads on its channel: order of media, text, and limits. */
export function ChannelPreview({
  brandName,
  channel,
  caption,
  mediaUrl,
  attributionCode,
}: {
  brandName: string;
  channel: string;
  caption: string;
  mediaUrl: string | null;
  attributionCode: string | null;
}) {
  const limit = CHARACTER_LIMITS[channel];
  const image = mediaUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt={`Gambar konten ${brandName}`}
      className={cn(
        "bg-muted w-full rounded-lg object-cover",
        channel === "instagram" ? "aspect-square max-w-sm" : "aspect-video",
      )}
      height={450}
      src={mediaUrl}
      width={800}
    />
  ) : channel === "instagram" ? (
    <p className="border-border text-muted-foreground flex aspect-square max-w-sm items-center justify-center rounded-lg border border-dashed p-4 text-center text-xs">
      Instagram membutuhkan gambar. Buat di Content Studio.
    </p>
  ) : null;

  const text = (
    <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">
      {caption}
    </p>
  );
  const link = attributionCode ? (
    <p className="text-muted-foreground font-mono text-xs break-all">
      Tautan atribusi: /r/{attributionCode}
    </p>
  ) : (
    <p className="text-muted-foreground text-xs">
      Tautan atribusi dibuat saat diterbitkan atau dijadwalkan.
    </p>
  );

  return (
    <div className="border-border bg-muted/20 space-y-3 rounded-xl border p-5">
      <p className="text-sm font-semibold">
        {channel === "email"
          ? `Dari: ${brandName}`
          : channel === "whatsapp"
            ? `Pesan dari ${brandName}`
            : brandName}
        <span className="text-muted-foreground block text-xs font-normal">
          Pratinjau {getChannelDisplayLabel(channel)}
        </span>
      </p>

      {channel === "email" ? (
        <p className="border-border border-b pb-2 text-sm font-medium break-words">
          Subjek: {caption.split(/(?<=[.!?])\s/)[0].slice(0, 70)}
        </p>
      ) : null}

      {channel === "whatsapp" ? (
        <div className="bg-background border-border max-w-sm space-y-2 rounded-lg border p-3">
          {image}
          {text}
        </div>
      ) : channel === "instagram" ? (
        <>
          {image}
          {text}
        </>
      ) : (
        <>
          {text}
          {image}
        </>
      )}

      {limit ? (
        <p
          className={cn(
            "text-xs",
            caption.length > limit
              ? "text-destructive"
              : "text-muted-foreground",
          )}
        >
          {caption.length} dari {limit} karakter
          {caption.length > limit ? ". Terlalu panjang untuk kanal ini." : ""}
        </p>
      ) : null}
      {link}
    </div>
  );
}
