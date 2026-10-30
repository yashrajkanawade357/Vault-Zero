import { motion } from "motion/react";
import { formatClock } from "../../lib/format";

const R = 52;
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
    <div className="relative grid size-32 shrink-0 place-items-center" role="timer" aria-label={`Burns in ${formatClock(remainingMs)}`}>
      <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90">
        <circle cx="60" cy="60" r={R} fill="none" className="stroke-surface-2" strokeWidth="8" />
        <motion.circle
          cx="60"
          cy="60"
          r={R}
          fill="none"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={C}
          className={urgent ? "stroke-accent" : "stroke-fg"}
          initial={false}
          animate={{ strokeDashoffset: C * (1 - fraction) }}
          transition={{ duration: 0.9, ease: "linear" }}
        />
      </svg>
      <motion.div
        className="flex flex-col items-center"
        animate={urgent ? { scale: [1, 1.05, 1] } : { scale: 1 }}
        transition={urgent ? { duration: 1, repeat: Infinity } : undefined}
      >
        <span className={`font-mono text-xl font-medium tabular-nums ${urgent ? "text-accent" : ""}`}>{formatClock(remainingMs)}</span>
        <span className="eyebrow text-muted">until burn</span>
      </motion.div>
    </div>
  );
}
