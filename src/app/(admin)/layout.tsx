import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { jwtVerify } from "jose";
import { AdminSidebar } from "@/components/admin/sidebar";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { sessionSecret } from "@/lib/env";
import { ensureOperatorsFromEnv } from "@/lib/bootstrap";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  try {
    await ensureOperatorsFromEnv();
  } catch (err) {
    console.error("[admin] ensureOperatorsFromEnv:", err);
  }
  const token = (await cookies()).get("grokbott_admin")?.value;
  if (!token) redirect("/login");
  try {
    await jwtVerify(token, new TextEncoder().encode(sessionSecret()));
  } catch {
    redirect("/login");
  }
  return (
    <div className="flex min-h-screen flex-col bg-background md:flex-row">
      <AdminSidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-end border-b border-border bg-[rgb(var(--surface-2))] px-6">
          <ThemeToggle />
        </header>
        <main className="mx-auto w-full max-w-[1400px] flex-1">{children}</main>
      </div>
    </div>
  );
}