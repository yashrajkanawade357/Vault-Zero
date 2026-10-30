import { motion } from "motion/react";
import { formatClock } from "../../lib/format";

const R = 50;
const C = 2 * Math.PI * R;

/** The sender picks 10 min, 1 h or 24 h; the receiver only knows expiresAt, so size the ring to the matching bucket. */
function bucketFor(remainingMs: number): number {
  if (remainingMs > 60 * 60_000) return 24 * 60 * 60_000;
  if (remainingMs > 10 * 60_000) return 60 * 60_000;
  return 10 * 60_000;
}

export function CountdownRing({ remainingMs }: { remainingMs: number }) {
  const fraction = Math.max(0, Math.min(1, remainingMs / bucketFor(remainingMs)));
  const urgent = remainingMs <= 60_000;
  return (
    <motion.div
      className={`relative grid size-36 shrink-0 place-items-center rounded-full border-2 border-black shadow-[4px_4px_0px_#000] ${urgent ? "bg-red-200" : "bg-white"}`}
      role="timer"
      aria-label={`Burns in ${formatClock(remainingMs)}`}
      animate={urgent ? { rotate: [0, -3, 3, 0] } : { rotate: 0 }}
      transition={urgent ? { duration: 0.5, repeat: Infinity, repeatDelay: 0.5 } : undefined}
    >
      <svg viewBox="0 0 120 120" className="absolute inset-1.5 -rotate-90">
        <circle cx="60" cy="60" r={R} fill="none" stroke="#000" strokeWidth="14" />
        <circle cx="60" cy="60" r={R} fill="none" className={urgent ? "stroke-red-200" : "stroke-white"} strokeWidth="10" />
        <motion.circle
          cx="60"
          cy="60"
          r={R}
          fill="none"
          strokeWidth="10"
          strokeDasharray={C}
          className={urgent ? "stroke-red-400" : "stroke-orange-300"}
          initial={false}
          animate={{ strokeDashoffset: C * (1 - fraction) }}
          transition={{ duration: 0.9, ease: "linear" }}
        />
      </svg>
      <div className="relative flex flex-col items-center">
        <span className="font-display text-3xl font-black leading-none tabular-nums">{formatClock(remainingMs)}</span>
        <span className="eyebrow mt-1 text-[10px] font-bold">until burn</span>
      </div>
    </motion.div>
  );
}
