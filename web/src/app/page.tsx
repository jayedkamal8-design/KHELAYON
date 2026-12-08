import {
  CalendarDays,
  ListOrdered,
  Palette,
  Radio,
  Trophy,
  Users,
} from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { BracketGraphic } from "@/components/BracketGraphic";
import { ButtonLink } from "@/components/Button";

const capabilities = [
  {
    icon: Users,
    title: "Registration",
    text: "Open registration for teams, individuals and pairs, review entries and record entry fee payments.",
  },
  {
    icon: Trophy,
    title: "Fixtures and brackets",
    text: "Round-robin, knockout and group-plus-knockout formats with seeded or random draws.",
  },
  {
    icon: CalendarDays,
    title: "Scheduling",
    text: "Allocate grounds and courts, set match times and catch clashes before you publish.",
  },
  {
    icon: Radio,
    title: "Live scoring",
    text: "Quick results or detailed scoring from a phone, with approval before a result is final.",
  },
  {
    icon: ListOrdered,
    title: "Standings and statistics",
    text: "Tables, rankings and statistics calculated automatically from approved results.",
  },
  {
    icon: Palette,
    title: "Publishing and media",
    text: "Public tournament pages and branded graphics built from your real tournament data.",
  },
];

const sports = [
  {
    n: "01",
    name: "Football",
    text: "Squads, lineups, goals, cards and league tables.",
  },
  {
    n: "02",
    name: "Cricket",
    text: "Innings, overs, wickets and net run rate, with ball-by-ball scoring.",
  },
  {
    n: "03",
    name: "Badminton",
    text: "Singles, doubles and mixed doubles with game-by-game scoring.",
  },
];

const steps = [
  { title: "Set up", text: "Create your tournament, choose the sport and the format." },
  { title: "Register", text: "Collect entries and approve teams and players." },
  { title: "Schedule", text: "Generate fixtures and assign grounds, courts and times." },
  { title: "Score and publish", text: "Record results, update standings and share them publicly." },
];

const audiences = [
  "Independent organizers",
  "Schools and colleges",
  "Universities",
  "Sports clubs",
  "Academies",
  "Corporate sports events",
];

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 lg:grid-cols-2 lg:py-24">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-ink-2">
              <span className="h-2 w-2 rounded-full bg-accent ring-1 ring-ink/20" />
              In early development
            </p>
            <h1 className="mt-6 text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
              Every Sport.
              <br />
              Every Tournament.
              <br />
              <span className="shadow-[inset_0_-0.18em_0_var(--color-accent)]">
                One Platform.
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-ink-2">
              Khelayon helps organizers run football, cricket and badminton
              tournaments, from registration to final standings, in one place.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/login" size="lg">
                Get started
              </ButtonLink>
              <ButtonLink href="#capabilities" size="lg" variant="secondary">
                See capabilities
              </ButtonLink>
            </div>
          </div>
          <BracketGraphic />
        </section>

        <section id="sports" className="scroll-mt-16 bg-ink text-white">
          <div className="mx-auto max-w-6xl px-5 py-20">
            <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">
              Built around the sports you run
            </h2>
            <p className="mt-3 max-w-2xl text-white/75">
              Three sports to start. Each has its own rules, scoring and
              statistics, so nothing is forced into a one-size-fits-all
              scoreboard.
            </p>
            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {sports.map((s) => (
                <div
                  key={s.name}
                  className="rounded-xl border border-white/10 bg-ink-2 p-6"
                >
                  <p className="text-sm font-semibold text-accent">{s.n}</p>
                  <h3 className="mt-6 text-2xl font-semibold">{s.name}</h3>
                  <p className="mt-2 text-white/75">{s.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section
          id="capabilities"
          className="mx-auto max-w-6xl scroll-mt-16 px-5 py-20"
        >
          <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">
            What Khelayon is being built to handle
          </h2>
          <p className="mt-3 max-w-2xl text-ink-2">
            Replace scattered spreadsheets, messaging groups and manual
            calculations with one organized system.
          </p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {capabilities.map(({ icon: Icon, title, text }) => (
              <div
                key={title}
                className="rounded-xl border border-line bg-surface p-6"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-ink text-accent">
                  <Icon size={20} aria-hidden />
                </span>
                <h3 className="mt-5 text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-sm text-muted">{text}</p>
              </div>
            ))}
          </div>
        </section>

        <section
          id="how-it-works"
          className="scroll-mt-16 border-y border-line bg-surface"
        >
          <div className="mx-auto max-w-6xl px-5 py-20">
            <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">
              How it works
            </h2>
            <ol className="mt-10 grid gap-8 md:grid-cols-4">
              {steps.map((s, i) => (
                <li key={s.title}>
                  <span className="flex h-9 w-9 items-center justify-center rounded-full border border-line text-sm font-semibold text-ink-2">
                    {i + 1}
                  </span>
                  <h3 className="mt-4 text-lg font-semibold">{s.title}</h3>
                  <p className="mt-2 text-sm text-muted">{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="who" className="mx-auto max-w-6xl scroll-mt-16 px-5 py-20">
          <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">
            Who it is for
          </h2>
          <p className="mt-3 max-w-2xl text-ink-2">
            Khelayon is organizer-first: made for the people who plan and run
            competitions.
          </p>
          <ul className="mt-8 flex flex-wrap gap-3">
            {audiences.map((a) => (
              <li
                key={a}
                className="rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium text-ink-2"
              >
                {a}
              </li>
            ))}
          </ul>
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-20">
          <div className="rounded-xl bg-ink px-8 py-14 text-center text-white">
            <h2 className="text-3xl font-semibold tracking-tight">
              Run your next tournament on Khelayon
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-white/75">
              Sign in with Google to set up your workspace.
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
