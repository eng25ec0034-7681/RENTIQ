"use client";

import { forwardRef } from "react";

interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  "aria-label"?: string;
  className?: string;
}

export const Switch = forwardRef<HTMLButtonElement, SwitchProps>(
  ({ checked, onCheckedChange, disabled = false, "aria-label": ariaLabel, className = "" }, ref) => {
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
        className={`relative inline-flex items-center justify-center rounded-full transition-colors duration-200 ease-out min-h-[44px] ${className}`}
        style={{ width: "44px", height: "26px" }}
      >
        <span
          className={`inline-block rounded-full transition-transform duration-200 ease-out ${
            checked ? "translate-x-[20px]" : "translate-x-[2px]"
          }`}
          style={{ width: "22px", height: "22px" }}
        />
      </button>
    );
  }
);

Switch.displayName = "Switch";
