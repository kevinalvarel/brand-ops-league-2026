"use client";

/** Explicit override for claims that have no source in Brand Hub. */
export function EndorseClaimsField({
  id,
  checked,
  onChange,
}: {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label
      className="flex min-h-11 cursor-pointer items-start gap-3 text-sm sm:min-h-9"
      htmlFor={id}
    >
      <input
        checked={checked}
        className="mt-1 size-4 shrink-0"
        id={id}
        onChange={(event) => onChange(event.target.checked)}
        type="checkbox"
      />
      <span>
        Sahkan klaim yang belum bersumber. Saya sudah memeriksa isinya dan
        bertanggung jawab atas kebenarannya.
      </span>
    </label>
  );
}
