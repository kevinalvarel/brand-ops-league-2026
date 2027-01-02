import Image from "next/image";

export function BrandOpsLogo({
  className = "h-7 w-auto",
  priority = false,
}: {
  className?: string;
  priority?: boolean;
}) {
  return (
    <>
      <Image
        alt="BrandOps"
        className={`${className} dark:hidden`}
        height={256}
        priority={priority}
        src="/brand/brandops-lockup.svg"
        width={800}
      />
      <Image
        alt="BrandOps"
        className={`hidden ${className} dark:block`}
        height={256}
        priority={priority}
        src="/brand/brandops-lockup-white.svg"
        width={800}
      />
    </>
  );
}

