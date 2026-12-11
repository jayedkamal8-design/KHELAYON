// Shared result shape for simple server actions (settings, publishing).
export type ActionState = { ok: boolean; message: string };

export const idleState: ActionState = { ok: false, message: "" };

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
