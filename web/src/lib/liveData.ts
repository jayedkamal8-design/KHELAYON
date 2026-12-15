import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_SETTINGS, parseEvents, type LiveEvent, type MatchSettings } from "./footballLive";

export type PublicLiveMatch = {
  id: string;
  roundLabel: string;
  matchNo: number;
  status: string;
  sport: string;
  tournamentName: string;
  homeName: string;
  awayName: string;
  motmName: string | null;
};

export type PublicLiveData = {
  match: PublicLiveMatch;
  events: LiveEvent[];
  serverTime: string;
  settings: MatchSettings;
};

// One live (or finished) match of a PUBLISHED tournament. Names only.
export async function loadPublicLive(
  supabase: SupabaseClient,
  slug: string,
  matchId: string
): Promise<PublicLiveData | null> {
  const { data, error } = await supabase.rpc("public_live_match", {
    p_slug: slug,
    p_match: matchId,
  });
  if (error || !data) return null;
  const d = data as Record<string, unknown>;
  const m = d.match as Record<string, unknown> | undefined;
  if (!m) return null;
  const raw = (d.settings ?? {}) as Record<string, unknown>;
  const num = (v: unknown, fallback: number): number => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  };
  return {
    match: {
      id: String(m.id),
      roundLabel: String(m.roundLabel ?? ""),
      matchNo: Number(m.matchNo ?? 0),
      status: String(m.status ?? ""),
      sport: String(m.sport ?? ""),
      tournamentName: String(m.tournamentName ?? ""),
      homeName: String(m.homeName ?? ""),
      awayName: String(m.awayName ?? ""),
      motmName: typeof m.motmName === "string" ? m.motmName : null,
    },
    events: parseEvents(d.events),
    serverTime: String(d.serverTime ?? new Date().toISOString()),
    settings: {
      matchMinutes: num(raw.matchMinutes, DEFAULT_SETTINGS.matchMinutes),
      extraTimeMinutes: Math.max(0, Number(raw.extraTimeMinutes) || 0),
      playersPerSide: num(raw.playersPerSide, DEFAULT_SETTINGS.playersPerSide),
    },
  };
}
