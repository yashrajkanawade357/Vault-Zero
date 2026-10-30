import { motion } from "motion/react";
import { useId } from "react";

interface Props<T extends number> {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
}

export function Segmented<T extends number>({ label, value, options, onChange, disabled }: Props<T>) {
  const id = useId();
  return (
    <fieldset className="flex flex-col gap-2 min-w-0" disabled={disabled}>
      <legend className="eyebrow text-muted mb-2">{label}</legend>
      <div className="grid grid-cols-3 rounded-xl border border-line bg-surface-2 p-1">
        {options.map((option) => {
          const active = option.value === value;
          return (
            <label key={option.value} className="relative cursor-pointer">
              <input
                type="radio"
                name={id}
                className="peer sr-only"
                checked={active}
                onChange={() => onChange(option.value)}
              />
              {active && (
                <motion.span
                  layoutId={`${id}-pill`}
                  className="absolute inset-0 rounded-lg bg-surface shadow-sm border border-line"
                  transition={{ type: "spring", stiffness: 500, damping: 38 }}
                />
              )}
              <span
                className={`relative block rounded-lg px-2 py-2 text-center text-sm font-medium transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-accent ${
                  active ? "text-fg" : "text-muted hover:text-fg"
                }`}
              >
                {option.label}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
