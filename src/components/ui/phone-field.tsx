"use client";

import { useState } from "react";
import {
  PHONE_MAX_DIGITS,
  phoneKeyDownGuard,
  phoneLiveFeedback,
  sanitizePhoneInput,
} from "@/lib/phone";
import { cn } from "@/lib/utils";

const inputClass =
  "w-full rounded-xl border border-card-border bg-background px-3 py-2.5 text-sm outline-none ring-accent focus:ring-2";

/**
 * Teléfono con validación en vivo: solo dígitos, sin letras.
 * Acepta local 04… / 4… y números internacionales (código de país, hasta 15 dígitos).
 */
export function PhoneField({
  name = "phone",
  label,
  defaultValue = "",
  className,
  onValidityChange,
}: {
  name?: string;
  label?: string;
  defaultValue?: string;
  className?: string;
  onValidityChange?: (ok: boolean) => void;
}) {
  const [value, setValue] = useState(() => sanitizePhoneInput(defaultValue));
  const feedback = phoneLiveFeedback(value);

  function update(nextRaw: string) {
    const next = sanitizePhoneInput(nextRaw);
    setValue(next);
    onValidityChange?.(phoneLiveFeedback(next).ok);
  }

  return (
    <label className={cn("block space-y-1.5", className)}>
      {label ? <span className="text-sm font-medium">{label}</span> : null}
      <input
        name={name}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={label ? undefined : "Teléfono"}
        required
        value={value}
        placeholder="Ej. 04241587905"
        maxLength={PHONE_MAX_DIGITS}
        aria-invalid={value.length > 0 && !feedback.ok}
        onChange={(e) => update(e.target.value)}
        onPaste={(e) => {
          e.preventDefault();
          update(e.clipboardData.getData("text"));
        }}
        onKeyDown={phoneKeyDownGuard}
        className={cn(
          inputClass,
          "tabular-nums",
          value.length > 0 && !feedback.ok && "border-danger focus:ring-danger/40",
          feedback.ok && "border-success/50 focus:ring-success/30",
        )}
      />
      <span
        className={cn(
          "block text-xs",
          feedback.ok ? "text-success" : value.length > 0 ? "text-danger" : "text-muted",
        )}
      >
        {feedback.message}
      </span>
    </label>
  );
}
