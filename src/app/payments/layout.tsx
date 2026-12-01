import type { Metadata } from "next";

export const metadata: Metadata = { referrer: "no-referrer", robots: { index: false, follow: false } };

export default function PaymentsLayout({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-4 py-10">{children}</main>;
}
