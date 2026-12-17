// Banner Studio design model. Stored as tournaments.banner_config (jsonb) —
// metadata only; images live in Supabase Storage.

export type BannerConfig = {
  template: string; // "auto" | template id
  accent: string; // hex color
  title: string; // "" = tournament name
  subtitle: string;
  textPosition: "bottom-left" | "bottom-center" | "center" | "top-left";
  showDetails: boolean; // sport · format · date · organizer row
  objectPosition: string; // custom-image crop anchor, e.g. "50% 50%"
};

export const DEFAULT_BANNER_CONFIG: BannerConfig = {
  template: "auto",
  accent: "#FF4D00",
  title: "",
  subtitle: "",
  textPosition: "bottom-left",
  showDetails: true,
  objectPosition: "50% 50%",
};

export const ACCENT_PRESETS = [
  { hex: "#FF4D00", label: "KHELAYON orange" },
  { hex: "#0F9D58", label: "Pitch green" },
  { hex: "#1E63E9", label: "Stadium blue" },
  { hex: "#C2185B", label: "Kit pink" },
  { hex: "#7C3AED", label: "Floodlight violet" },
  { hex: "#F59E0B", label: "Golden ball" },
  { hex: "#0E7490", label: "Teal" },
  { hex: "#111827", label: "Ink" },
];

export type Template = {
  id: string;
  label: string;
  sport: "football" | "cricket" | "badminton" | "all";
  family: "stadium" | "energy" | "minimal";
};

export const TEMPLATES: Template[] = [
  { id: "football-stadium", label: "Floodlit pitch", sport: "football", family: "stadium" },
  { id: "football-energy", label: "Matchday energy", sport: "football", family: "energy" },
  { id: "football-minimal", label: "Clean kit", sport: "football", family: "minimal" },
  { id: "cricket-stadium", label: "Stadium lights", sport: "cricket", family: "stadium" },
  { id: "cricket-energy", label: "Power play", sport: "cricket", family: "energy" },
  { id: "cricket-minimal", label: "Scorecard classic", sport: "cricket", family: "minimal" },
  { id: "badminton-stadium", label: "Arena glow", sport: "badminton", family: "stadium" },
  { id: "badminton-energy", label: "Rally speed", sport: "badminton", family: "energy" },
  { id: "badminton-minimal", label: "Court clean", sport: "badminton", family: "minimal" },
];

export function templatesForSport(sport: string): Template[] {
  const s = sport === "football" || sport === "cricket" || sport === "badminton" ? sport : "all";
  return TEMPLATES.filter((t) => t.sport === s || t.sport === "all");
}

export function resolveTemplate(config: BannerConfig, sport: string): Template {
  const found = TEMPLATES.find((t) => t.id === config.template);
  if (found) return found;
  const family = config.template.endsWith("energy")
    ? "energy"
    : config.template.endsWith("minimal")
      ? "minimal"
      : "stadium";
  const sportTemplates = templatesForSport(sport);
  return (
    sportTemplates.find((t) => t.family === family) ??
    sportTemplates[0] ??
    TEMPLATES[0]
  );
}

export function parseBannerConfig(raw: unknown): BannerConfig {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_BANNER_CONFIG };
  const r = raw as Record<string, unknown>;
  const pick = <K extends keyof BannerConfig>(k: K, fallback: BannerConfig[K]): BannerConfig[K] =>
    typeof r[k] === typeof fallback ? (r[k] as BannerConfig[K]) : fallback;
  return {
    template: pick("template", DEFAULT_BANNER_CONFIG.template),
    accent: pick("accent", DEFAULT_BANNER_CONFIG.accent),
    title: pick("title", DEFAULT_BANNER_CONFIG.title),
    subtitle: pick("subtitle", DEFAULT_BANNER_CONFIG.subtitle),
    textPosition: pick("textPosition", DEFAULT_BANNER_CONFIG.textPosition),
    showDetails: pick("showDetails", DEFAULT_BANNER_CONFIG.showDetails),
    objectPosition: pick("objectPosition", DEFAULT_BANNER_CONFIG.objectPosition),
  };
}
