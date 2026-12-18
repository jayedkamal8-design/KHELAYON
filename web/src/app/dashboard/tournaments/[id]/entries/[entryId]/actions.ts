"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { ASSIGNABLE_STATUSES } from "@/lib/entryMeta";
import { UUID_PATTERN, type ActionState } from "@/lib/formState";
import {
  validatePayment,
  type PaymentFormState,
  type PaymentFormValues,
} from "@/lib/entryValidation";

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v.trim() : "";
}

const nz = (s: string): string | null => (s === "" ? null : s);

function refresh(tournamentId: string, entryId: string) {
  revalidatePath(`/dashboard/tournaments/${tournamentId}/entries/${entryId}`);
  revalidatePath(`/dashboard/tournaments/${tournamentId}/entries`);
}

export async function updateEntryStatus(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const tournamentId = text(formData, "tournamentId");
  const entryId = text(formData, "entryId");
  const status = text(formData, "status");
  if (
    !UUID_PATTERN.test(tournamentId) ||
    !UUID_PATTERN.test(entryId) ||
    !ASSIGNABLE_STATUSES.includes(status as (typeof ASSIGNABLE_STATUSES)[number])
  ) {
    return { ok: false, message: "Invalid request." };
  }

  const rawReason = formData.get("reason");
  const reason = typeof rawReason === "string" ? rawReason.trim() : "";
  if (reason.length > 500) {
    return { ok: false, message: "Keep the rejection reason under 500 characters." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data, error } = await supabase
    .from("entries")
    .update({
      status,
      // The reason belongs to a rejection only; other statuses clear it.
      rejection_reason: status === "rejected" ? reason || null : null,
    })
    .eq("id", entryId)
    .eq("tournament_id", tournamentId)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    return {
      ok: false,
      message: "The status could not be changed. You may not have permission.",
    };
  }
  refresh(tournamentId, entryId);
  return { ok: true, message: "Status updated." };
}

export async function setPaymentOverride(
  _previous: ActionState,
  formData: FormData
): Promise<ActionState> {
  const tournamentId = text(formData, "tournamentId");
  const entryId = text(formData, "entryId");
  const value = text(formData, "override");
  if (
    !UUID_PATTERN.test(tournamentId) ||
    !UUID_PATTERN.test(entryId) ||
    !["none", "waived", "disputed"].includes(value)
  ) {
    return { ok: false, message: "Invalid request." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data, error } = await supabase
    .from("entries")
    .update({ payment_override: value === "none" ? null : value })
    .eq("id", entryId)
    .eq("tournament_id", tournamentId)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    return { ok: false, message: "The payment flag could not be changed." };
  }
  refresh(tournamentId, entryId);
  return { ok: true, message: "Saved." };
}

export async function recordPayment(
  _previous: PaymentFormState,
  formData: FormData
): Promise<PaymentFormState> {
  const tournamentId = text(formData, "tournamentId");
  const entryId = text(formData, "entryId");
  if (!UUID_PATTERN.test(tournamentId) || !UUID_PATTERN.test(entryId)) {
    return { ok: false, message: "Invalid request.", errors: {} };
  }

  const values: PaymentFormValues = {
    kind: text(formData, "kind"),
    amount: text(formData, "amount"),
    method: text(formData, "method"),
    paidOn: text(formData, "paidOn"),
    reference: text(formData, "reference"),
    notes: text(formData, "notes"),
  };
  const errors = validatePayment(values);
  if (Object.keys(errors).length > 0) {
    return { ok: false, message: "Please fix the highlighted fields.", errors };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { error } = await supabase.from("payments").insert({
    entry_id: entryId,
    kind: values.kind,
    amount: Number(values.amount),
    method: values.method,
    paid_on: values.paidOn,
    reference: nz(values.reference),
    notes: nz(values.notes),
    recorded_by: user.id,
  });

  if (error) {
    return {
      ok: false,
      message: "The payment could not be recorded. You may not have permission.",
      errors: {},
    };
  }
  refresh(tournamentId, entryId);
  return { ok: true, message: "Recorded.", errors: {} };
}
