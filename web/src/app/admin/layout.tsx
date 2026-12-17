import { Suspense, type ReactNode } from "react";
import { requireAdmin } from "@/lib/admin";
import { AdminNav } from "./AdminNav";

export const metadata = {
  title: "Platform admin — KHELAYON",
  robots: { index: false, follow: false },
};

async function Shell({ children }: { children: ReactNode }) {
  // Server-side Super Admin gate — no client field can grant this.
  await requireAdmin();

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <div className="border-b border-line bg-ink text-canvas">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <p className="font-display text-sm font-black uppercase tracking-widest">
            KHELAYON · Platform admin
          </p>
          <p className="text-xs text-canvas/70">Restricted area · all actions are logged</p>
        </div>
      </div>
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 lg:grid-cols-[200px_1fr]">
        <aside className="lg:sticky lg:top-8 lg:self-start">
          <AdminNav />
        </aside>
        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
