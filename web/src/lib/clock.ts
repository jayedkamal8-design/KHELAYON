// Server-trusted "now". Components must not call Date.now() directly during
// render (react-hooks/purity); time comparisons go through this helper.
export function currentServerTime(): number {
  return Date.now();
}

// One global promo window — evaluated against server time only.
export function promoWindowLive(
  p: {
    is_active: boolean;
    is_paused: boolean;
    starts_at: string | null;
    ends_at: string | null;
  } | null
): boolean {
  if (!p || !p.is_active || p.is_paused || !p.starts_at || !p.ends_at) return false;
  const now = currentServerTime();
  return now >= new Date(p.starts_at).getTime() && now < new Date(p.ends_at).getTime();
}
