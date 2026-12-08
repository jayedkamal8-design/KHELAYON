const W = 100;
const H = 24;
const xs = [8, 128, 248, 368];
const r0 = Array.from({ length: 8 }, (_, i) => 24 + 36 * i);
const next = (c: number[]) =>
  Array.from({ length: c.length / 2 }, (_, k) => (c[2 * k] + c[2 * k + 1]) / 2);
const cols: number[][] = [r0];
cols.push(next(cols[0]));
cols.push(next(cols[1]));
cols.push(next(cols[2]));

export function BracketGraphic() {
  return (
    <figure className="rounded-xl bg-ink p-5 sm:p-6">
      <svg
        viewBox="0 0 480 300"
        role="img"
        aria-label="Illustrative tournament bracket"
        className="h-auto w-full"
      >
        {cols.slice(0, 3).map((col, ci) =>
          cols[ci + 1].map((m, k) => {
            const x = xs[ci] + W;
            const a = col[2 * k];
            const b = col[2 * k + 1];
            return (
              <path
                key={`line-${ci}-${k}`}
                d={`M${x} ${a} H${x + 10} V${b} M${x} ${b} H${x + 10} M${x + 10} ${m} H${xs[ci + 1]}`}
                fill="none"
                stroke="#4a5a50"
                strokeWidth="1.5"
              />
            );
          })
        )}
        {cols.map((col, ci) =>
          col.map((c, i) => (
            <g key={`slot-${ci}-${i}`}>
              <rect
                x={xs[ci]}
                y={c - H / 2}
                width={W}
                height={H}
                rx="4"
                fill={ci === 3 ? "#ff4f1f" : "#26332b"}
              />
              <rect
                x={xs[ci] + 10}
                y={c - 2}
                width={ci === 3 ? 44 : 56 - ci * 8}
                height="4"
                rx="2"
                fill={ci === 3 ? "#0b130f" : "#4a5a50"}
              />
            </g>
          ))
        )}
      </svg>
      <figcaption className="mt-4 text-xs text-white/70">
        Illustrative layout. Not real tournament data.
      </figcaption>
    </figure>
  );
}
