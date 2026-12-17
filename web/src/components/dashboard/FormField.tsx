import type { ReactNode } from "react";

export const inputClass =
  "h-11 w-full rounded-sm border border-line bg-surface px-3 text-base text-ink placeholder:text-muted focus:border-ink";
// Dropdowns need the same field chrome plus the kh-select native-widget
// pinning from globals.css (visible arrow, readable option list).
export const selectClass = inputClass + " kh-select";
export const textareaClass =
  "w-full rounded-sm border border-line bg-surface px-3 py-2 text-base text-ink placeholder:text-muted focus:border-ink";

export function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="block text-sm font-semibold">
        {label}
      </label>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
      <div className="mt-1.5">{children}</div>
      {error && (
        <p id={`${htmlFor}-error`} role="alert" className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
