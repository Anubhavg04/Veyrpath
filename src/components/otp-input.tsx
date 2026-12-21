"use client";
import { useState } from "react";

// One native field retains platform autofill, selection, arrow keys and undo.
export function OtpInput({
  error,
  clear,
}: {
  error: boolean;
  clear: () => void;
}) {
  const [digits, setDigits] = useState("");
  const [cursor, setCursor] = useState(0);
  return (
    <div className="vp-otp">
      <input
        id="code"
        name="code"
        type="text"
        dir="ltr"
        inputMode="numeric"
        autoComplete="one-time-code"
        required
        aria-invalid={error}
        aria-describedby={error ? "otp-help otp-error" : "otp-help"}
        value={digits}
        onChange={(event) => {
          const input = event.currentTarget;
          const value = input.value.replace(/[^0-9]/g, "").slice(0, 6);
          setDigits(value);
          setCursor(
            Math.min(input.selectionStart ?? value.length, value.length),
          );
          clear();
        }}
        onPaste={(event) => {
          const value = event.clipboardData
            .getData("text")
            .replace(/[\s-]/g, "");
          if (!/^\d{6}$/.test(value)) return;
          event.preventDefault();
          setDigits(value);
          setCursor(6);
          clear();
          const field = event.currentTarget;
          requestAnimationFrame(() => field.setSelectionRange(6, 6));
        }}
        onSelect={(e) => setCursor(e.currentTarget.selectionStart ?? 0)}
        onClick={(e) => {
          const field = e.currentTarget;
          const rect = field.getBoundingClientRect();
          const index = Math.min(
            digits.length,
            Math.max(0, Math.floor((6 * (e.clientX - rect.left)) / rect.width)),
          );
          field.setSelectionRange(index, index + 1);
          setCursor(index);
        }}
      />
      <div aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} data-active={Math.min(cursor, 5) === i}>
            {digits[i]}
          </span>
        ))}
      </div>
      <span className="sr-only" id="otp-help">
        Enter all six digits. You can paste the full code.
      </span>
    </div>
  );
}
