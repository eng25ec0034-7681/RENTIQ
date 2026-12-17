interface DutySwitchProps {
  on: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}

export function DutySwitch({ on, onChange, disabled = false }: DutySwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`rq-switch ${on ? "rq-switch-on" : ""}`}
    >
      <span className="rq-switch-knob" />
    </button>
  );
}
