"use client";

import { useId, useState } from "react";
import { Icon } from "@/components/icon";

/** A password box with a button to show or hide what's typed. */
export function PasswordField({
  label,
  name,
  autoComplete,
  placeholder,
  value,
  onChange,
  invalid,
  describedBy,
}: {
  label: string;
  name: string;
  autoComplete: "current-password" | "new-password";
  placeholder?: string;
  value?: string;
  onChange?: (value: string) => void;
  invalid?: boolean;
  describedBy?: string;
}) {
  const [visible, setVisible] = useState(false);
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="password-input">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          required
          minLength={8}
          maxLength={72}
          placeholder={placeholder}
          spellCheck={false}
          autoCapitalize="none"
          {...(value !== undefined ? { value, onChange: (event: React.ChangeEvent<HTMLInputElement>) => onChange?.(event.target.value) } : {})}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
        />
        <button type="button" className="password-toggle" onClick={() => setVisible((shown) => !shown)} aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible} aria-controls={id}>
          <Icon name={visible ? "eyeOff" : "eye"} size={18} />
        </button>
      </div>
    </div>
  );
}
