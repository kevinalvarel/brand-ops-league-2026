import Link from "next/link";

import { BrandOpsLogo } from "@/components/features/brandops-logo";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="bg-background flex min-h-svh flex-col">
      <header className="border-border flex h-16 items-center border-b px-4 sm:px-8">
        <Link className="flex items-center" href="/">
          <BrandOpsLogo className="h-7 w-auto" priority />
        </Link>
      </header>
      <main className="flex flex-1 items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}

