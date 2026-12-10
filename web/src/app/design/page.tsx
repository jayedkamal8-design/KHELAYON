import type { Metadata } from "next";
import { DemoFrame } from "@/components/product/DemoFrame";
import { StandingsTable } from "@/components/product/StandingsTable";
import { FixtureList } from "@/components/product/FixtureList";
import { ScoreBoard } from "@/components/product/ScoreBoard";
import { DashboardPreview } from "@/components/product/DashboardPreview";
import { StatusChip } from "@/components/product/StatusChip";
import { demoFixtureGroups, demoStandings } from "@/lib/demoData";

export const metadata: Metadata = {
  title: "Design gallery (temporary)",
  robots: { index: false, follow: false },
};

export default function DesignGallery() {
  return (
    <main className="mx-auto max-w-6xl space-y-16 px-5 py-12">
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-muted">
          Temporary page, will be removed
        </p>
        <h1 className="mt-2 font-display text-5xl font-black uppercase">
          Component gallery
        </h1>
      </header>

      <section>
        <h2 className="font-display text-2xl font-extrabold uppercase">Status chips</h2>
        <div className="mt-4 flex flex-wrap gap-2">
          <StatusChip status="draft" />
          <StatusChip status="scheduled" />
          <StatusChip status="published" />
          <StatusChip status="live" />
          <StatusChip status="completed" />
        </div>
      </section>

      <section>
        <h2 className="mb-6 font-display text-2xl font-extrabold uppercase">Standings</h2>
        <DemoFrame>
          <StandingsTable rows={demoStandings} />
        </DemoFrame>
      </section>

      <section>
        <h2 className="mb-6 font-display text-2xl font-extrabold uppercase">Fixtures</h2>
        <DemoFrame>
          <FixtureList groups={demoFixtureGroups} />
        </DemoFrame>
      </section>

      <section className="bg-night px-5 py-10 sm:px-8">
        <h2 className="mb-6 font-display text-2xl font-extrabold uppercase text-white">
          Match centre
        </h2>
        <DemoFrame dark>
          <ScoreBoard />
        </DemoFrame>
      </section>

      <section>
        <h2 className="mb-6 font-display text-2xl font-extrabold uppercase">
          Organizer dashboard
        </h2>
        <DemoFrame>
          <DashboardPreview />
        </DemoFrame>
      </section>
    </main>
  );
}
