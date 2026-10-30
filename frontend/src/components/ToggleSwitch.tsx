import type { ReactNode } from "react";

/** The library's ToggleSwitch as a controlled input. */
export function ToggleSwitch({ checked, onChange, children }: { checked: boolean; onChange: (checked: boolean) => void; children: ReactNode }) {
  return (
    <label className="relative inline-flex w-fit cursor-pointer items-center gap-3">
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="relative h-7 w-12 rounded-full border-2 border-black bg-zinc-400 transition-colors peer-checked:bg-orange-300 peer-checked:shadow-[2px_2px_0px_#000] peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-black after:absolute after:left-[3px] after:top-[3px] after:size-[18px] after:rounded-full after:border-2 after:border-black after:bg-white after:transition-transform after:content-[''] peer-checked:after:translate-x-5" />
      <span className="flex items-center gap-1.5 text-sm font-bold">{children}</span>
    </label>
  );
}
