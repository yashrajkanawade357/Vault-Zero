import { Flame } from "lucide-react";
import { motion } from "motion/react";
import { Link } from "react-router";

/**
 * One screen for expired, used up and never existed, so the page never reveals which.
 * `afterLastDownload` is only set when this visitor just used the final download.
 */
export function Gone({ afterLastDownload = false }: { afterLastDownload?: boolean }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-start gap-6 py-6"
    >
      <motion.span
        className="grid size-16 place-items-center rounded-2xl bg-surface-2 text-muted"
        initial={{ rotate: -8, scale: 0.8 }}
        animate={{ rotate: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 220, damping: 14 }}
      >
        <Flame size={28} />
      </motion.span>
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl sm:text-4xl font-bold">{afterLastDownload ? "That was the last download." : "This vault is gone."}</h1>
        <p className="max-w-[52ch] text-muted">
          {afterLastDownload
            ? "Your files are downloading. The link has now burned and the files are being deleted from storage."
            : "The link has expired, its downloads have been used, or it never existed. Ask the sender for a new link."}
        </p>
      </div>
      <Link to="/" className="rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-semibold hover:bg-surface-2">
        Send your own files
      </Link>
    </motion.section>
  );
}
