"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  slugify,
  validate,
  type CreateState,
  type FormValues,
} from "@/lib/tournamentValidation";
import { parsePaymentMethods } from "@/lib/tournamentValidation";
import { assertEntitled } from "@/lib/entitlements";
import { isBannerUrlFor } from "@/lib/bannerUrl";

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

function randomSuffix(): string {
  return Math.random().toString(36).slice(2, 6).padEnd(4, "0");
}

export async function createTournament(
  _previous: CreateState,
  formData: FormData
): Promise<CreateState> {
  const values: FormValues = {
    name: text(formData, "name"),
    sport: text(formData, "sport"),
    description: text(formData, "description"),
    format: text(formData, "format"),
    participantType: text(formData, "participantType"),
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

  // Never trust the browser: validate everything again on the server.
  const errors = validate(values, "all");
  if (Object.keys(errors).length > 0) {
    return { errors, message: "Please fix the highlighted fields." };
  }

  const supabase = await createClient();

  // Server-side plan enforcement: active-tournament limit + account
  // suspension. Never trust hidden fields or the UI alone.
  try {
    await assertEntitled(supabase, "create_tournament");
  } catch (e) {
    return {
      errors: {},
      message: e instanceof Error ? e.message : "Your plan does not allow this action.",
    };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Banner Studio: staged uploads live in the caller's own media folder
  // until the tournament exists; anything else is rejected.
  const bannerUrl = text(formData, "bannerUrl");
  const bannerThumbUrl = text(formData, "bannerThumbUrl");
  if (bannerUrl && !isBannerUrlFor(bannerUrl, user.id)) {
    return { errors: {}, message: "The banner could not be verified. Upload it again." };
  }
  if (bannerThumbUrl && !isBannerUrlFor(bannerThumbUrl, user.id)) {
    return { errors: {}, message: "The banner thumbnail could not be verified. Upload it again." };
  }
  let bannerConfig: Record<string, unknown> | null = null;
  const bannerConfigRaw = text(formData, "bannerConfig");
  if (bannerConfigRaw) {
    try {
      const parsed = JSON.parse(bannerConfigRaw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) bannerConfig = parsed;
    } catch {
      return { errors: {}, message: "The banner design could not be saved. Try again." };
    }
  }

  // New tournaments go into the user's personal workspace for now.
  const { data: workspace } = await supabase
    .from("organizations")
    .select("id")
    .eq("type", "personal")
    .eq("created_by", user.id)
    .limit(1)
    .maybeSingle();

  if (!workspace) {
    return {
      errors: {},
      message:
        "Your workspace could not be found. Please sign out, sign in again and retry.",
    };
  }

  const base = slugify(values.name);

  for (let attempt = 0; attempt < 5; attempt++) {
    const slug =
      attempt === 0 ? base : `${base.slice(0, 55)}-${randomSuffix()}`;

    const { data, error } = await supabase
      .from("tournaments")
      .insert({
        organization_id: workspace.id,
        name: values.name,
        slug,
        sport: values.sport,
        description: values.description || null,
        format: values.format,
        participant_type: values.participantType,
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
        banner_url: bannerUrl || null,
        banner_thumb_url: bannerThumbUrl || bannerUrl || null,
        banner_config: bannerConfig,
        created_by: user.id,
      })
      .select("id")
      .single();

    if (!error && data) {
      redirect(`/dashboard/tournaments/${data.id}`);
    }
    // 23505 = the web address (slug) is already taken: try another one.
    if (error?.code !== "23505") {
      // Leave the real reason in the server logs (Vercel) for debugging.
      console.error("createTournament failed:", error.code, error.message);
      return {
        errors: {},
        message: "The tournament could not be saved. Please try again.",
      };
    }
  }

  return {
    errors: {},
    message: "Could not create a unique web address. Please try again.",
  };
}
