"use client";

import { forwardRef } from "react";

interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  "aria-label"?: string;
}

export const Switch = forwardRef<HTMLButtonElement, SwitchProps>(
  ({ checked, onCheckedChange, disabled = false, "aria-label": ariaLabel }, ref) => {
    const handleKeyDown = (e: React.KeyboardEvent) => {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        onCheckedChange(!checked);
      }
    };

    return (
      <button
        ref={ref}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        onKeyDown={handleKeyDown}
        className={`relative inline-flex items-center justify-center p-1 rounded-full transition-colors duration-200 ease-out min-h-[44px] min-w-[44px] ${
          checked ? "bg-emerald-500" : "bg-slate-300"
        }`}
        style={{ width: "52px", height: "32px" }}
      >
        <span
          className={`inline-block rounded-full bg-white shadow-md transition-transform duration-200 ease-out ${
            checked ? "translate-x-[22px]" : "translate-x-[2px]"
          }`}
          style={{ width: "28px", height: "28px" }}
        />
      </button>
    );
  }
);

Switch.displayName = "Switch";
