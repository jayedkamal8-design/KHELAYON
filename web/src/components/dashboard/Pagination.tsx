import Link from "next/link";

export const PAGE_SIZES = [20, 50, 100];
const DEFAULT_SIZE = 20;

/** Parse ?page= and ?size= from searchParams, safely. */
export function parsePagination(sp: {
  page?: string | string[];
  size?: string | string[];
} | null | undefined): { page: number; pageSize: number } {
  const page = Math.max(
    1,
    Number.parseInt(String(sp?.page ?? "1"), 10) || 1
  );
  const rawSize = Number.parseInt(
    String(sp?.size ?? DEFAULT_SIZE),
    10
  );
  const pageSize = PAGE_SIZES.includes(rawSize) ? rawSize : DEFAULT_SIZE;
  return { page, pageSize };
}

function pageList(current: number, pages: number): (number | "…")[] {
  if (pages <= 7) {
    return Array.from({ length: pages }, (_, i) => i + 1);
  }
  const wanted = new Set<number>([1, pages, current, current - 1, current + 1]);
  if (current <= 3) [2, 3, 4].forEach((n) => wanted.add(n));
  if (current >= pages - 2) {
    [pages - 3, pages - 2, pages - 1].forEach((n) => wanted.add(n));
  }
  const sorted = [...wanted]
    .filter((n) => n >= 1 && n <= pages)
    .sort((a, b) => a - b);
  const out: (number | "…")[] = [];
  let prev = 0;
  for (const n of sorted) {
    if (n - prev > 1) out.push("…");
    out.push(n);
    prev = n;
  }
  return out;
}

type Props = {
  basePath: string;
  /** 1-based, already clamped to the real page count. */
  page: number;
  pageSize: number;
  total: number;
  /** Extra query params preserved across page/size links (e.g. ?tab=). */
  params?: Record<string, string>;
};

/**
 * Server-safe pagination controls (plain links, no client state):
 * "Showing X–Y of Z", prev/next, numbered pages, per-page switch.
 */
export function Pagination({
  basePath,
  page,
  pageSize,
  total,
  params = {},
}: Props) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (p: number, size = pageSize) => {
    const q = new URLSearchParams({
      ...params,
      page: String(p),
      size: String(size),
    });
    return `${basePath}?${q.toString()}`;
  };

  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const cell =
    "border border-line px-2 py-1 leading-none hover:bg-surface";
  const disabled =
    "border border-line px-2 py-1 leading-none text-muted opacity-50";

  return (
    <nav
      className="flex flex-wrap items-center justify-between gap-4 pt-4 text-sm"
      aria-label="Pagination"
    >
      <p className="text-muted">
        {total === 0
          ? "Nothing to show"
          : `Showing ${from}\u2013${to} of ${total}`}
      </p>

      {pages > 1 && (
        <div className="flex items-center gap-1">
          {page > 1 ? (
            <Link href={href(page - 1)} className={cell}>
              &larr; Prev
            </Link>
          ) : (
            <span className={disabled} aria-disabled>
              &larr; Prev
            </span>
          )}
          {pageList(page, pages).map((n, i) =>
            n === "…" ? (
              <span key={`gap-${i}`} className="px-1 text-muted">
                &hellip;
              </span>
            ) : n === page ? (
              <span
                key={n}
                aria-current="page"
                className="border border-ink px-2 py-1 font-semibold leading-none"
              >
                {n}
              </span>
            ) : (
              <Link key={n} href={href(n)} className={cell}>
                {n}
              </Link>
            )
          )}
          {page < pages ? (
            <Link href={href(page + 1)} className={cell}>
              Next &rarr;
            </Link>
          ) : (
            <span className={disabled} aria-disabled>
              Next &rarr;
            </span>
          )}
        </div>
      )}

      <div className="flex items-center gap-2 text-muted">
        <span className="text-xs uppercase tracking-widest">Per page</span>
        {PAGE_SIZES.map((s) =>
          s === pageSize ? (
            <span key={s} className="font-semibold text-ink">
              {s}
            </span>
          ) : (
            <Link key={s} href={href(1, s)} className="underline">
              {s}
            </Link>
          )
        )}
      </div>
    </nav>
  );
}
