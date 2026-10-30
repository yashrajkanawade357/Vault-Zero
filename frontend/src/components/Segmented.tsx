import { motion } from "motion/react";
import { useId } from "react";

const pill = {
  violet: "bg-violet-300",
  pink: "bg-pink-300",
  cyan: "bg-cyan-300",
  lime: "bg-lime-300",
  orange: "bg-orange-300",
} as const;

interface Props<T extends number> {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  color?: keyof typeof pill;
  disabled?: boolean;
}

export function Segmented<T extends number>({ label, value, options, onChange, color = "violet", disabled }: Props<T>) {
  const id = useId();
  return (
    <fieldset className="flex min-w-0 flex-col" disabled={disabled}>
      <legend className="eyebrow mb-2">{label}</legend>
      <div className="grid grid-cols-3 overflow-hidden rounded-md border-2 border-black bg-white shadow-[4px_4px_0px_#000]">
        {options.map((option, i) => {
          const active = option.value === value;
          return (
            <label key={option.value} className={`relative cursor-pointer ${i > 0 ? "border-l-2 border-black" : ""}`}>
              <input type="radio" name={id} className="peer sr-only" checked={active} onChange={() => onChange(option.value)} />
              {active && (
                <motion.span
                  layoutId={`${id}-pill`}
                  className={`absolute inset-0 ${pill[color]}`}
                  transition={{ type: "spring", stiffness: 500, damping: 40 }}
                />
              )}
              <span className="relative block px-2 py-3 text-center text-sm font-bold peer-focus-visible:underline peer-focus-visible:decoration-2 hover:bg-black/5">
                {option.label}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
