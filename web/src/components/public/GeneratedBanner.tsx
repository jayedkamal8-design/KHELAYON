// The automatically generated tournament banner: a real rendered design
// (layered SVG sport art + typography) driven by the tournament's data and
// the Banner Studio config. Used everywhere a custom image is absent —
// there is never a blank banner area.

import {
  DEFAULT_BANNER_CONFIG,
  parseBannerConfig,
  resolveTemplate,
  type BannerConfig,
} from "@/lib/bannerConfig";
import { formatDate, formatInfo, sportInfo } from "@/lib/tournamentMeta";

export type BannerSource = {
  name: string;
  sport: string;
  format: string | null;
  start_date: string | null;
  banner_url: string | null;
  banner_thumb_url: string | null;
  banner_config: unknown;
  logo_url?: string | null;
  organizerName?: string | null;
};

function SportArt({ sport, family, accent }: { sport: string; family: string; accent: string }) {
  const stroke = accent;
  if (sport === "cricket") {
    return (
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden>
        {/* stadium glow arc */}
        <ellipse cx="1220" cy="140" rx="620" ry="320" fill="none" stroke={stroke} strokeOpacity="0.35" strokeWidth="3" />
        <ellipse cx="1220" cy="140" rx="480" ry="240" fill="none" stroke="#fff" strokeOpacity="0.12" strokeWidth="2" />
        {/* pitch strip */}
        <rect x="980" y="560" width="420" height="120" rx="8" fill="#fff" fillOpacity="0.06" transform="rotate(-18 1190 620)" />
        <line x1="1010" y1="640" x2="1360" y2="525" stroke="#fff" strokeOpacity="0.18" strokeWidth="3" />
        {/* ball seam */}
        <circle cx="330" cy="620" r="150" fill="none" stroke={stroke} strokeOpacity="0.5" strokeWidth="4" />
        <path d="M 240 520 Q 330 620 240 720" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="5" strokeDasharray="14 12" />
        {family === "energy" && (
          <>
            <path d="M 0 260 L 1600 90" stroke={stroke} strokeOpacity="0.25" strokeWidth="60" />
            <path d="M 0 430 L 1600 260" stroke="#fff" strokeOpacity="0.07" strokeWidth="26" />
          </>
        )}
        {family === "stadium" && (
          <g opacity="0.5">
            {[130, 420, 710, 1000, 1290, 1580].map((x) => (
              <line key={x} x1={x} y1="0" x2={x - 120} y2="360" stroke="#fff" strokeOpacity="0.07" strokeWidth="46" />
            ))}
          </g>
        )}
      </svg>
    );
  }
  if (sport === "badminton") {
    return (
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden>
        {/* court lines */}
        <rect x="120" y="470" width="1360" height="360" fill="none" stroke="#fff" strokeOpacity="0.16" strokeWidth="3" />
        <line x1="800" y1="470" x2="800" y2="830" stroke="#fff" strokeOpacity="0.16" strokeWidth="3" />
        <line x1="120" y1="600" x2="1480" y2="600" stroke="#fff" strokeOpacity="0.10" strokeWidth="2" />
        {/* net */}
        <line x1="800" y1="440" x2="800" y2="480" stroke={stroke} strokeWidth="5" />
        {/* shuttle silhouette */}
        <g transform="translate(1230 240) rotate(-24)">
          <circle cx="0" cy="60" r="26" fill={stroke} fillOpacity="0.9" />
          <path d="M -8 40 L -60 -80 L -20 -70 L 0 -8 L 20 -70 L 60 -80 L 8 40 Z" fill="#fff" fillOpacity="0.22" />
        </g>
        {/* speed lines */}
        <line x1="180" y1="180" x2="520" y2="180" stroke={stroke} strokeOpacity="0.55" strokeWidth="8" strokeLinecap="round" />
        <line x1="180" y1="230" x2="420" y2="230" stroke="#fff" strokeOpacity="0.2" strokeWidth="5" strokeLinecap="round" />
        {family === "energy" && (
          <>
            <path d="M 0 720 L 1600 520" stroke={stroke} strokeOpacity="0.2" strokeWidth="70" />
            <path d="M 0 850 L 1600 650" stroke="#fff" strokeOpacity="0.06" strokeWidth="30" />
          </>
        )}
        {family === "stadium" && (
          <circle cx="360" cy="330" r="260" fill="none" stroke={stroke} strokeOpacity="0.25" strokeWidth="3" />
        )}
      </svg>
    );
  }
  // football (default)
  return (
    <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden>
      {/* pitch arc + centre circle */}
      <circle cx="1240" cy="450" r="330" fill="none" stroke="#fff" strokeOpacity="0.14" strokeWidth="3" />
      <circle cx="1240" cy="450" r="130" fill="none" stroke="#fff" strokeOpacity="0.14" strokeWidth="3" />
      <line x1="1240" y1="0" x2="1240" y2="900" stroke="#fff" strokeOpacity="0.10" strokeWidth="3" />
      {/* pentagon / ball */}
      <g transform="translate(300 300)">
        <polygon points="0,-120 114,-37 70,97 -70,97 -114,-37" fill="none" stroke={stroke} strokeOpacity="0.7" strokeWidth="5" />
        <polygon points="0,-52 50,-16 31,42 -31,42 -50,-16" fill={stroke} fillOpacity="0.35" />
      </g>
      {/* dynamic streaks */}
      <path d="M 0 640 L 1600 380" stroke={stroke} strokeOpacity="0.3" strokeWidth="72" />
      <path d="M 0 800 L 1600 540" stroke="#fff" strokeOpacity="0.08" strokeWidth="34" />
      {family === "energy" && (
        <>
          <path d="M 0 180 L 1600 -60" stroke="#fff" strokeOpacity="0.1" strokeWidth="24" />
          <rect x="90" y="90" width="220" height="12" rx="6" fill={stroke} />
        </>
      )}
      {family === "stadium" && (
        <g opacity="0.55">
          {[60, 340, 620, 900, 1180, 1460].map((x) => (
            <line key={x} x1={x} y1="0" x2={x + 140} y2="300" stroke="#fff" strokeOpacity="0.08" strokeWidth="42" />
          ))}
        </g>
      )}
    </svg>
  );
}

export function GeneratedBanner({
  t,
  config,
  compact,
  thumb,
}: {
  t: BannerSource;
  config?: BannerConfig;
  compact?: boolean;
  thumb?: boolean;
}) {
  const cfg: BannerConfig = config ?? parseBannerConfig(t.banner_config) ?? DEFAULT_BANNER_CONFIG;
  const template = resolveTemplate(cfg, t.sport);
  const sport = sportInfo(t.sport);
  const title = (cfg.title || t.name).trim();
  const subtitle = cfg.subtitle.trim();
  const details = [
    sport?.label ?? t.sport,
    t.format ? formatInfo(t.format)?.label ?? t.format : null,
    t.start_date ? formatDate(t.start_date) : null,
    t.organizerName ?? null,
  ].filter(Boolean) as string[];

  const positionClass =
    cfg.textPosition === "center"
      ? "items-center justify-center text-center"
      : cfg.textPosition === "top-left"
        ? "items-start justify-start pt-8 sm:pt-10"
        : cfg.textPosition === "bottom-center"
          ? "items-end justify-center pb-8 text-center sm:pb-10"
          : "items-end justify-start pb-8 sm:pb-10";

  const minimal = template.family === "minimal";

  return (
    <div
      className={`relative w-full overflow-hidden ${thumb ? "aspect-[16/9]" : compact ? "aspect-[16/9]" : "aspect-[16/9] max-h-[340px]"}`}
      style={{ background: minimal ? "#12141C" : "#0B0E17" }}
    >
      <SportArt sport={t.sport} family={template.family} accent={cfg.accent} />
      {/* readability scrim */}
      <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(8,10,16,0) 25%, rgba(8,10,16,0.72) 78%)" }} />
      {t.logo_url && (
        // eslint-disable-next-line @next/next/no-img-element -- storage image
        <img
          src={t.logo_url}
          alt=""
          className={`absolute ${thumb ? "right-3 top-3 h-8" : "right-5 top-5 h-12 sm:h-14"} w-auto rounded-sm bg-white/90 p-1`}
        />
      )}
      <div className={`absolute inset-0 flex ${positionClass} px-5 sm:px-8`}>
        <div className={thumb ? "max-w-[85%]" : "max-w-[78%]"}>
          <p
            className={`font-display font-black uppercase leading-[0.92] tracking-tight text-white ${
              thumb ? "text-lg" : "text-3xl sm:text-5xl"
            }`}
            style={{ textShadow: "0 2px 14px rgba(0,0,0,0.45)" }}
          >
            {title}
          </p>
          {subtitle && !thumb && (
            <p className="mt-2 text-sm font-semibold uppercase tracking-widest text-white/85 sm:text-base">
              {subtitle}
            </p>
          )}
          {cfg.showDetails && (
            <p
              className={`mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold uppercase tracking-widest text-white/80 ${
                thumb ? "text-[9px]" : "text-[11px] sm:text-xs"
              }`}
            >
              {details.map((d, i) => (
                <span key={d + i} className="flex items-center gap-2">
                  {i > 0 && <span aria-hidden className="h-1 w-1 rounded-full" style={{ background: cfg.accent }} />}
                  {d}
                </span>
              ))}
            </p>
          )}
          {!compact && !thumb && (
            <span
              className="mt-3 block h-1.5 w-20 rounded-full"
              style={{ background: cfg.accent }}
              aria-hidden
            />
          )}
        </div>
      </div>
    </div>
  );
}
