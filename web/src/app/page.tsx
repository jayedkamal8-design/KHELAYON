import type { ReactNode } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { ButtonLink } from "@/components/Button";
import { DemoFrame } from "@/components/product/DemoFrame";
import { ScoreBoard } from "@/components/product/ScoreBoard";
import { DashboardPreview } from "@/components/product/DashboardPreview";
import { FixtureList } from "@/components/product/FixtureList";
import { StandingsTable } from "@/components/product/StandingsTable";
import { demoFixtureGroups, demoStandings } from "@/lib/demoData";
import {
  GameScores,
  OverTracker,
  PitchDiagram,
} from "@/components/landing/SportDiagrams";

const eyebrow = "text-xs font-semibold uppercase tracking-widest";

// Keep these two lists honest. Move an item from "next" to "available"
// only after it has been built and tested.
const availableNow = [
  "Sign in with Google and get your own workspace",
  "Create football, cricket and badminton tournaments",
  "Set the format, dates, entry fee and venue details",
  "Edit, publish and unpublish a tournament",
  "A public tournament page you can share",
];
const comingNext = [
  "Online registration and manual payment tracking",
  "Fixture generation, brackets and standings",
  "Scheduling with grounds and courts",
  "Live scoring for all three sports",
  "Branded tournament graphics",
];

const showcase: {
  n: string;
  title: string;
  text: string;
  live: boolean;
  tag: string;
  body: ReactNode;
}[] = [
  {
    n: "01",
    title: "Organizer dashboard",
    text: "One place for your tournaments, what needs attention, and what is on next. The version available today covers your tournaments and their setup; matches and registrations will join it later.",
    live: true,
    tag: "Early version live",
    body: <DashboardPreview />,
  },
  {
    n: "02",
    title: "Fixtures",
    text: "Draws, rounds, grounds and kick-off times in a list that reads at a glance, with clashes flagged before anything is published.",
    live: false,
    tag: "Planned",
    body: <FixtureList groups={demoFixtureGroups} />,
  },
  {
    n: "03",
    title: "Standings",
    text: "League tables calculated from approved results only, so the table always matches the scores.",
    live: false,
    tag: "Planned",
    body: <StandingsTable rows={demoStandings} />,
  },
  {
    n: "04",
    title: "Match centre",
    text: "A scoreboard built for the touchline: the live score, the clock and every event, entered from a phone.",
    live: false,
    tag: "Planned",
    body: <ScoreBoard />,
  },
];

const chapters = [
  {
    n: "01",
    name: "Football",
    text: "Squads and lineups, goals, assists and cards, extra time and penalty shootouts, league tables and top scorers.",
    diagram: <PitchDiagram />,
  },
  {
    n: "02",
    name: "Cricket",
    text: "Innings, overs and ball-by-ball scoring, extras and dismissals, targets, net run rate, ties and no-results.",
    diagram: <OverTracker />,
  },
  {
    n: "03",
    name: "Badminton",
    text: "Singles, doubles and mixed doubles, one player in several categories, game and point scoring, retirements and walkovers.",
    diagram: <GameScores />,
  },
];

const steps = [
  { n: "01", title: "Set up", text: "Name it, pick the sport and the format.", live: true },
  { n: "02", title: "Register", text: "Collect and approve entries.", live: false },
  { n: "03", title: "Draw and schedule", text: "Fixtures, grounds, courts and times.", live: false },
  { n: "04", title: "Score", text: "Results from the touchline.", live: false },
  { n: "05", title: "Publish", text: "One public page for everyone.", live: true },
];

const audiences = [
  ["Independent organizers", "Weekend leagues and local cups"],
  ["Schools and colleges", "Inter-house and inter-school competitions"],
  ["Universities", "Intra-university festivals and leagues"],
  ["Sports clubs", "Internal leagues and open tournaments"],
  ["Academies", "Age-group events and showcases"],
  ["Corporate sports events", "Company tournaments and sports days"],
];

export default function Home() {
  return (
    <>
      <SiteHeader tone="dark" />
      <main>
        {/* HERO */}
        <section className="bg-night text-white">
          <div className="mx-auto max-w-6xl px-5 pb-16 pt-14 lg:pb-24 lg:pt-20">
            <p className={`${eyebrow} text-white/70`}>
              <span lang="bn">খেলায়ন</span> · Tournament operations for Bangladesh
            </p>
            <h1 className="mt-5 font-display text-[11vw] font-black uppercase leading-[0.88] tracking-tight sm:text-7xl lg:text-9xl">
              Every Sport.
              <br />
              Every Tournament.
              <br />
              <span className="text-accent">One Platform.</span>
            </h1>
            <div className="mt-8 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <p className="max-w-xl text-lg text-white/80">
                Run football, cricket and badminton tournaments from first
                registration to final standings, without spreadsheets and
                scattered chat groups.
              </p>
              <div className="flex flex-wrap gap-3">
                <ButtonLink href="/login" variant="accent" size="lg">
                  Get started
                </ButtonLink>
                <ButtonLink href="#capabilities" variant="inverse" size="lg">
                  See the product
                </ButtonLink>
              </div>
            </div>

            <div className="mx-auto mt-14 max-w-4xl">
              <DemoFrame dark caption="A planned match centre screen. Sample data for illustration. Not a real tournament.">
                <ScoreBoard />
              </DemoFrame>
            </div>
          </div>
        </section>

        {/* SPORTS STRIP */}
        <div className="overflow-hidden border-y border-night-line bg-night-2 text-white" aria-hidden>
          <p className="whitespace-nowrap py-4 text-center font-display text-2xl font-extrabold uppercase tracking-widest sm:text-3xl">
            Football <span className="px-3 text-accent">/</span> Cricket{" "}
            <span className="px-3 text-accent">/</span> Badminton{" "}
            <span className="px-3 text-accent">/</span> Football{" "}
            <span className="px-3 text-accent">/</span> Cricket
          </p>
        </div>

        {/* PRODUCT SHOWCASE */}
        <section id="capabilities" className="mx-auto max-w-6xl scroll-mt-16 px-5 py-20 lg:py-28">
          <p className={`${eyebrow} text-muted`}>The product</p>
          <h2 className="mt-2 max-w-3xl font-display text-5xl font-black uppercase leading-[0.95] tracking-tight sm:text-6xl">
            Four screens that run a tournament
          </h2>
          <p className="mt-4 max-w-2xl text-ink-2">
            Every screen below is shown with invented sample data inside a
            dashed frame. The tag on each one says whether it exists today.
          </p>

          <div className="mt-16 space-y-20 lg:space-y-28">
            {showcase.map((s, i) => (
              <article key={s.n} className="grid gap-8 lg:grid-cols-12 lg:items-center lg:gap-12">
                <div className={`lg:col-span-4 ${i % 2 === 1 ? "lg:order-2" : ""}`}>
                  <p className="font-display text-8xl font-black leading-none text-line">
                    {s.n}
                  </p>
                  <h3 className="mt-2 font-display text-4xl font-extrabold uppercase tracking-tight">
                    {s.title}
                  </h3>
                  <span
                    className={`mt-3 inline-block rounded-sm px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                      s.live ? "bg-turf/15 text-[#14633c]" : "bg-line text-ink-2"
                    }`}
                  >
                    {s.tag}
                  </span>
                  <p className="mt-4 text-ink-2">{s.text}</p>
                </div>
                <div className={`min-w-0 lg:col-span-8 ${i % 2 === 1 ? "lg:order-1" : ""}`}>
                  <DemoFrame>{s.body}</DemoFrame>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* SPORT CHAPTERS */}
        <section id="sports" className="scroll-mt-16 bg-night text-white">
          <div className="mx-auto max-w-6xl px-5 py-20 lg:py-28">
            <p className={`${eyebrow} text-white/70`}>Built for each sport</p>
            <h2 className="mt-2 max-w-3xl font-display text-5xl font-black uppercase leading-[0.95] tracking-tight sm:text-6xl">
              Not one scoreboard for everything
            </h2>
            <div className="mt-14 divide-y divide-night-line border-y border-night-line">
              {chapters.map((c) => (
                <article key={c.name} className="grid gap-8 py-12 lg:grid-cols-2 lg:items-center lg:gap-14">
                  <div>
                    <p className="font-display text-xl font-extrabold text-accent">{c.n}</p>
                    <h3 className="mt-1 font-display text-6xl font-black uppercase leading-none sm:text-7xl">
                      {c.name}
                    </h3>
                    <p className="mt-5 max-w-md text-white/80">{c.text}</p>
                  </div>
                  <DemoFrame dark caption="Illustrative example. Sample data, not a real match.">
                    {c.diagram}
                  </DemoFrame>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* WORKFLOW */}
        <section id="how-it-works" className="mx-auto max-w-6xl scroll-mt-16 px-5 py-20 lg:py-28">
          <p className={`${eyebrow} text-muted`}>One tournament, start to finish</p>
          <ol className="mt-8 grid border-t border-ink/20 md:grid-cols-5">
            {steps.map((s) => (
              <li key={s.n} className="border-b border-line py-6 md:border-b-0 md:border-r md:px-5 md:first:pl-0 md:last:border-r-0">
                <p className="font-display text-6xl font-black leading-none">{s.n}</p>
                <h3 className="mt-3 font-display text-2xl font-extrabold uppercase">
                  {s.title}
                </h3>
                <p className="mt-1 text-sm text-ink-2">{s.text}</p>
                <span
                  className={`mt-3 inline-block text-[11px] font-bold uppercase tracking-wider ${
                    s.live ? "text-[#14633c]" : "text-muted"
                  }`}
                >
                  {s.live ? "Available today" : "Planned"}
                </span>
              </li>
            ))}
          </ol>
        </section>

        {/* AUDIENCES */}
        <section id="who" className="scroll-mt-16 border-t border-line bg-surface">
          <div className="mx-auto max-w-6xl px-5 py-20 lg:py-28">
            <p className={`${eyebrow} text-muted`}>Who it is for</p>
            <h2 className="mt-2 max-w-3xl font-display text-5xl font-black uppercase leading-[0.95] tracking-tight sm:text-6xl">
              Made for the people who organize
            </h2>
            <ul className="mt-12 border-t border-ink/20">
              {audiences.map(([name, text]) => (
                <li
                  key={name}
                  className="flex flex-col gap-1 border-b border-line py-5 sm:flex-row sm:items-baseline sm:justify-between"
                >
                  <span className="font-display text-3xl font-extrabold uppercase sm:text-4xl">
                    {name}
                  </span>
                  <span className="text-sm text-muted">{text}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* STATUS */}
        <section className="mx-auto max-w-6xl px-5 py-20">
          <p className={`${eyebrow} text-muted`}>Where we are today</p>
          <p className="mt-2 max-w-2xl text-ink-2">
            Khelayon is in early development. This is what you can use now and
            what is coming.
          </p>
          <div className="mt-8 grid gap-10 md:grid-cols-2">
            <div>
              <h3 className="font-display text-2xl font-extrabold uppercase">Available now</h3>
              <ul className="mt-3 border-t border-ink/20">
                {availableNow.map((item) => (
                  <li key={item} className="flex gap-3 border-b border-line py-2.5 text-sm">
                    <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 bg-turf" />
                    {item}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted">
                Tournament setup only: formats are saved, but fixtures are not
                generated yet.
              </p>
            </div>
            <div>
              <h3 className="font-display text-2xl font-extrabold uppercase">Coming next</h3>
              <ul className="mt-3 border-t border-ink/20">
                {comingNext.map((item) => (
                  <li key={item} className="flex gap-3 border-b border-line py-2.5 text-sm text-ink-2">
                    <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 border border-ink/40" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* FINAL CTA */}
        <section className="bg-night text-white">
          <div className="mx-auto max-w-6xl px-5 py-20 text-center lg:py-28">
            <h2 className="font-display text-5xl font-black uppercase leading-[0.95] tracking-tight sm:text-7xl">
              Set up your first tournament
            </h2>
            <p className="mx-auto mt-4 max-w-md text-white/75">
              Sign in with Google and create a tournament in a few minutes.
            </p>
            <div className="mt-8">
              <ButtonLink href="/login" variant="accent" size="lg">
                Get started
              </ButtonLink>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
