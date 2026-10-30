import { motion } from "motion/react";

const bar = {
  orange: "bg-orange-300",
  cyan: "bg-cyan-300",
  lime: "bg-lime-300",
  pink: "bg-pink-300",
} as const;

/** The library's ProgressBar, with the percentage riding inside the fill. */
export function ProgressBar({ value, color = "orange", label }: { value: number; color?: keyof typeof bar; label: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div
      className="h-10 w-full overflow-hidden rounded-md border-2 border-black bg-white shadow-[2px_2px_0px_#000]"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.floor(pct)}
    >
      <motion.div
        className={`flex h-full items-center justify-end overflow-hidden border-r-2 border-black ${bar[color]} ${pct === 0 ? "border-r-0" : ""}`}
        initial={false}
        animate={{ width: `${pct}%` }}
        transition={{ type: "spring", stiffness: 90, damping: 22 }}
      >
        {pct >= 8 && (
          <span className={`mr-2 font-mono text-sm tabular-nums ${pct === 100 ? "font-bold" : "font-medium opacity-70"}`}>{Math.floor(pct)}%</span>
        )}
      </motion.div>
    </div>
  );
}
