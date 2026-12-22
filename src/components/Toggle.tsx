interface ToggleProps {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description?: string;
}

export function RuleToggle({ checked, onChange, label, description }: ToggleProps) {
  return (
    <div className="rule-row">
      <div className="rule-copy">
        <div className="rule-title">{label}</div>
        {description && <div className="rule-desc">{description}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className="switch"
        onClick={() => onChange(!checked)}
      >
        <span className="switch-thumb" />
      </button>
    </div>
  );
}
