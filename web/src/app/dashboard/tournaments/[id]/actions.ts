"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { TOURNAMENT_COLUMNS, type Tournament } from "@/lib/tournamentMeta";
import {
  validate,
  type CreateState,
  type FormValues,
} from "@/lib/tournamentValidation";
import { parsePaymentMethods } from "@/lib/tournamentValidation";
import { UUID_PATTERN, type ActionState } from "@/lib/formState";
import { isBannerUrlFor, removeBannerObject } from "@/lib/bannerUrl";

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

// Sport, format and participant type are fixed after creation (they will
// drive fixtures later), so they are read from the saved tournament here and
// never from the browser.
export async function updateTournament(
  _previous: CreateState,
  formData: FormData
): Promise<CreateState> {
  const id = text(formData, "id");
  if (!UUID_PATTERN.test(id)) {
    return { errors: {}, message: "Tournament not found." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: row } = await supabase
    .from("tournaments")
    .select(TOURNAMENT_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (!row) return { errors: {}, message: "Tournament not found." };
  const current = row as unknown as Tournament;

  const values: FormValues = {
    name: text(formData, "name"),
    sport: current.sport,
    description: text(formData, "description"),
    format: current.format,
    participantType: current.participant_type,
    startDate: text(formData, "startDate"),
    endDate: text(formData, "endDate"),
    registrationDeadline: text(formData, "registrationDeadline"),
    registrationOpensAt: text(formData, "registrationOpensAt"),
    maxEntries: text(formData, "maxEntries"),
    entryFee: text(formData, "entryFee"),
    entryFeeCurrency: text(formData, "entryFeeCurrency") || "BDT",
    entryFeeNotes: text(formData, "entryFeeNotes"),
    venueNotes: text(formData, "venueNotes"),
    paymentRequired: text(formData, "paymentRequired") === "paid" ? "paid" : "free",
    paymentBeforeApproval: text(formData, "paymentBeforeApproval") === "1" ? "1" : "",
    paymentMethods: text(formData, "paymentMethods"),
  };
  // A free tournament never stores a fee, whatever the form sent.
  if (values.paymentRequired === "free") values.entryFee = "";

  const errors = validate(values, "all");
  if (Object.keys(errors).length > 0) {
    return { errors, message: "Please fix the highlighted fields." };
  }

  // Match settings (football edit form only; other sports do not send them).
  const patch: Record<string, unknown> = {
    name: values.name,
    description: values.description || null,
    start_date: values.startDate || null,
    end_date: values.endDate || null,
    registration_deadline: values.registrationDeadline || null,
    registration_opens_at: values.registrationOpensAt
      ? `${values.registrationOpensAt}T00:00:00+06:00`
      : null,
    max_entries: values.maxEntries === "" ? null : Number(values.maxEntries),
    entry_fee: values.entryFee === "" ? null : Number(values.entryFee),
    entry_fee_currency: values.entryFeeCurrency || "BDT",
    entry_fee_notes: values.entryFeeNotes || null,
    payment_methods: parsePaymentMethods(values.paymentMethods).filter(
      (m) => m.method && m.number.trim()
    ),
    payment_required_before_approval: values.paymentBeforeApproval === "1",
    venue_notes: values.venueNotes || null,
  };

  // Banner Studio: design config + custom image (replace/remove). URLs must
  // live in the caller's own folder or this tournament's folder. Replaced
  // and removed objects are cleaned up best-effort.
  const bannerConfigRaw = text(formData, "bannerConfig");
  if (bannerConfigRaw) {
    try {
      const parsed = JSON.parse(bannerConfigRaw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        patch.banner_config = parsed;
      }
    } catch {
      return { errors: {}, message: "The banner design could not be saved. Try again." };
    }
  }
  const bannerUrl = text(formData, "bannerUrl");
  const bannerThumbUrl = text(formData, "bannerThumbUrl");
  const bannerRemove = text(formData, "bannerRemove") === "1";
  if (bannerRemove) {
    patch.banner_url = null;
    patch.banner_thumb_url = null;
    if (current.banner_url) await removeBannerObject(current.banner_url);
    if (current.banner_thumb_url) await removeBannerObject(current.banner_thumb_url);
  } else if (bannerUrl && bannerUrl !== current.banner_url) {
    if (!isBannerUrlFor(bannerUrl, user.id, current.id) || !isBannerUrlFor(bannerThumbUrl || bannerUrl, user.id, current.id)) {
      return { errors: {}, message: "The banner could not be verified. Upload it again." };
    }
    patch.banner_url = bannerUrl;
    patch.banner_thumb_url = bannerThumbUrl || bannerUrl;
    if (current.banner_url) await removeBannerObject(current.banner_url);
    if (current.banner_thumb_url && current.banner_thumb_url !== current.banner_url) {
      await removeBannerObject(current.banner_thumb_url);
    }
  }
  const matchMinutes = text(formData, "matchMinutes");
  const extraTimeMinutes = text(formData, "extraTimeMinutes");
  const playersPerSide = text(formData, "playersPerSide");
  if (matchMinutes !== "" || extraTimeMinutes !== "" || playersPerSide !== "") {
    const m = Number(matchMinutes);
    const x = Number(extraTimeMinutes);
    const p = Number(playersPerSide);
    if (!Number.isInteger(m) || m < 2 || m > 240 || m % 2 !== 0) {
      return {
        errors: {},
        message: "Match length must be an even number of minutes between 2 and 240 (two equal halves).",
      };
    }
    if (!Number.isInteger(x) || x < 0 || x > 120 || x % 2 !== 0) {
      return {
        errors: {},
        message: "Extra time must be 0 (none) or an even number of minutes between 2 and 120.",
      };
    }
    if (!Number.isInteger(p) || p < 3) {
      return { errors: {}, message: "Players per side must be at least 3." };
    }
    patch.match_minutes = m;
    patch.extra_time_minutes = x;
    patch.players_per_side = p;
  }

  // Group settings (group-stage tournaments only).
  if (current.format === "groups") {
    const gc = Number(text(formData, "groupCount"));
    const q = Number(text(formData, "qualifyPerGroup"));
    if (!Number.isInteger(gc) || gc < 2 || gc > 8) {
      return { errors: {}, message: "The number of groups must be 2 to 8." };
    }
    if (q !== 1 && q !== 2) {
      return {
        errors: {},
        message: "Qualifiers per group must be 1 (winners only) or 2 (top two).",
      };
    }
    patch.group_count = gc;
    patch.qualify_per_group = q;
  }

  const { data, error } = await supabase
    .from("tournaments")
    .update(patch)
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    const reason = error?.message ?? "";
    // Leave the real reason in the server logs (Vercel) for debugging.
    console.error(
      "updateTournament failed:",
      error?.code ?? "no-row",
      reason || "update returned no row (RLS blocked it or wrong id)"
    );
    if (reason.includes("Match settings cannot be changed after a match has started")) {
      return {
        errors: {},
        message:
          "Match settings cannot be changed anymore: a match in this tournament has already started.",
      };
    }
    return {
      errors: {},
      message:
        "Your changes could not be saved. You may not have permission to edit this tournament.",
    };
  }

  redirect(`/dashboard/tournaments/${id}`);
}

export async function setTournamentStatus(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const id = text(formData, "id");
  const status = text(formData, "status");
  if (!UUID_PATTERN.test(id) || (status !== "draft" && status !== "published")) {
    return { ok: false, message: "Invalid request." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data, error } = await supabase
    .from("tournaments")
    .update({ status })
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    return {
      ok: false,
      message: "The status could not be changed. You may not have permission.",
    };
  }

  revalidatePath(`/dashboard/tournaments/${id}`);
  return {
    ok: true,
    message: status === "published" ? "Published." : "Unpublished.",
  };
}

// Archive when permanent deletion is refused (financial records), or as a
// softer end-of-life. Keeps every record; hides the tournament from public
// pages (status = archived).
export async function archiveTournament(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const id = text(formData, "id");
  const reason = text(formData, "reason");
  if (!UUID_PATTERN.test(id)) return { ok: false, message: "Invalid request." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { error } = await supabase.rpc("archive_tournament", {
    p_tournament: id,
    p_reason: reason,
  });
  if (error) {
    return {
      ok: false,
      message: error.code === "P0001" ? error.message : "The tournament could not be archived.",
    };
  }

  revalidatePath(`/dashboard/tournaments/${id}`);
  revalidatePath("/dashboard/tournaments");
  revalidatePath("/explore");
  return { ok: true, message: "Tournament archived. You can still see all its records." };
}

// Permanent deletion. The database refuses when payments were recorded
// (financial records must be kept — archive instead) and only the owner or
// a platform administrator may delete. Cascades fixtures, entries, results
// and events; writes an audit record with the counts.
export async function deleteTournamentAction(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const id = text(formData, "id");
  const nameConfirm = text(formData, "nameConfirm");
  const reason = text(formData, "reason");
  if (!UUID_PATTERN.test(id) || nameConfirm === "") {
    return { ok: false, message: "Type the tournament name to confirm deletion." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: t } = await supabase
    .from("tournaments")
    .select("id, name, banner_url, banner_thumb_url, logo_url")
    .eq("id", id)
    .maybeSingle();
  if (!t) return { ok: false, message: "Tournament not found." };

  const typed = nameConfirm.trim().replace(/\s+/g, " ");
  const actual = (t.name as string).trim().replace(/\s+/g, " ");
  if (typed.toLowerCase() !== actual.toLowerCase()) {
    return { ok: false, message: `The name does not match. Type "${actual}" exactly to confirm.` };
  }

  // Best-effort storage cleanup (banner/logo) before the row disappears.
  try {
    const paths: string[] = [];
    for (const v of [t.banner_url, t.logo_url]) {
      if (typeof v === "string" && v !== "" && !v.startsWith("http")) paths.push(v);
    }
    if (paths.length > 0) {
      await supabase.storage.from("media").remove(paths);
    }
  } catch {
    // Non-fatal: the database deletion below is the source of truth.
  }

  const { error } = await supabase.rpc("delete_tournament", {
    p_tournament: id,
    p_reason: reason,
  });
  if (error) {
    return {
      ok: false,
      message:
        error.code === "P0001"
          ? error.message
          : "The tournament could not be deleted. Try archiving it instead.",
    };
  }

  revalidatePath("/dashboard/tournaments");
  redirect("/dashboard/tournaments");
}
