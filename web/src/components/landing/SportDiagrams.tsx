// Original illustrations for the landing page. All values are invented
// examples and are shown inside a "Demo data" frame.

const FORMATION: { n: number; x: number; y: number; keeper?: boolean }[] = [
  { n: 1, x: 32, y: 135, keeper: true },
  { n: 2, x: 100, y: 45 },
  { n: 5, x: 100, y: 105 },
  { n: 4, x: 100, y: 165 },
  { n: 3, x: 100, y: 225 },
  { n: 8, x: 185, y: 70 },
  { n: 6, x: 185, y: 135 },
  { n: 10, x: 185, y: 200 },
  { n: 7, x: 275, y: 60 },
  { n: 9, x: 275, y: 135 },
  { n: 11, x: 275, y: 210 },
];

export function PitchDiagram() {
  const line = "#4a5a50";
  return (
    <svg
      viewBox="0 0 420 270"
      role="img"
      aria-label="Illustrative football lineup in a 4-3-3 formation"
      className="h-auto w-full"
    >
      <rect x="10" y="10" width="400" height="250" fill="none" stroke={line} strokeWidth="1.5" />
      <line x1="210" y1="10" x2="210" y2="260" stroke={line} strokeWidth="1.5" />
      <circle cx="210" cy="135" r="36" fill="none" stroke={line} strokeWidth="1.5" />
      <rect x="10" y="75" width="64" height="120" fill="none" stroke={line} strokeWidth="1.5" />
      <rect x="346" y="75" width="64" height="120" fill="none" stroke={line} strokeWidth="1.5" />
      <rect x="10" y="105" width="24" height="60" fill="none" stroke={line} strokeWidth="1.5" />
      <rect x="386" y="105" width="24" height="60" fill="none" stroke={line} strokeWidth="1.5" />
      {FORMATION.map((p) => (
        <g key={p.n}>
          <circle
            cx={p.x}
            cy={p.y}
            r="11"
            fill={p.keeper ? "#c98a1b" : "#1e8a55"}
            stroke="#ffffff"
            strokeWidth="1.5"
          />
          <text
            x={p.x}
            y={p.y + 3.5}
            textAnchor="middle"
            fontSize="10"
            fontWeight="700"
            fill="#ffffff"
          >
            {p.n}
          </text>
        </g>
      ))}
    </svg>
  );
}

type Ball = { label: string; runs: number; legal: boolean; wicket?: boolean };

const OVER: Ball[] = [
  { label: "1", runs: 1, legal: true },
  { label: "•", runs: 0, legal: true },
  { label: "4", runs: 4, legal: true },
  { label: "W", runs: 0, legal: true, wicket: true },
  { label: "Wd", runs: 1, legal: false },
  { label: "2", runs: 2, legal: true },
  { label: "1", runs: 1, legal: true },
];

function ballStyle(b: Ball): string {
  if (b.wicket) return "bg-danger text-white";
  if (!b.legal) return "border border-white/50 text-white";
  if (b.runs === 4) return "bg-brass text-night";
  return "bg-night-line text-white";
}

export function OverTracker() {
  const runs = OVER.reduce((sum, b) => sum + b.runs, 0);
  const wickets = OVER.filter((b) => b.wicket).length;
  const legal = OVER.filter((b) => b.legal).length;
  return (
    <div className="text-white">
      <p className="text-xs font-semibold uppercase tracking-widest text-white/70">
        Over 14 · {legal} legal balls
      </p>
      <ol className="mt-4 flex flex-wrap gap-2" aria-label="Deliveries in this over">
        {OVER.map((b, i) => (
          <li
            key={i}
            className={`flex h-11 w-11 items-center justify-center rounded-full text-sm font-bold tabular-nums ${ballStyle(b)}`}
          >
            {b.label}
          </li>
        ))}
      </ol>
      <p className="mt-5 font-display text-4xl font-black tabular-nums">
        {runs} runs <span className="text-white/50">·</span> {wickets} wicket
      </p>
      <p className="mt-1 text-xs text-white/60">
        A wide (Wd) adds a run but is not a legal ball.
      </p>
    </div>
  );
}

const GAMES = [
  { a: 21, b: 17 },
  { a: 18, b: 21 },
  { a: 21, b: 19 },
];

export function GameScores() {
  const winsA = GAMES.filter((g) => g.a > g.b).length;
  const winsB = GAMES.length - winsA;
  return (
    <div className="text-white">
      <p className="text-xs font-semibold uppercase tracking-widest text-white/70">
        Best of three · Pair 1 v Pair 2
      </p>
      <ul className="mt-4 space-y-4">
        {GAMES.map((g, i) => (
          <li key={i}>
            <div className="flex items-baseline justify-between text-sm">
              <span className="font-semibold">Game {i + 1}</span>
              <span className="font-display text-2xl font-black tabular-nums">
                {g.a} – {g.b}
              </span>
            </div>
            <div className="mt-1 grid gap-1" aria-hidden>
              <div className="h-1.5 bg-white/10">
                <div
                  className={g.a > g.b ? "h-full bg-accent" : "h-full bg-white/40"}
                  style={{ width: `${(g.a / 21) * 100}%` }}
                />
              </div>
              <div className="h-1.5 bg-white/10">
                <div
                  className={g.b > g.a ? "h-full bg-accent" : "h-full bg-white/40"}
                  style={{ width: `${(g.b / 21) * 100}%` }}
                />
              </div>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-5 font-display text-4xl font-black tabular-nums">
        Pair {winsA > winsB ? 1 : 2} wins {Math.max(winsA, winsB)}–{Math.min(winsA, winsB)}
      </p>
    </div>
  );
}
