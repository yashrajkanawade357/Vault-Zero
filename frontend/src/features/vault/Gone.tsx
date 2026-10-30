import { Flame } from "lucide-react";
import { motion } from "motion/react";
import { Link } from "react-router";
import { dialog, fill } from "../../components/nb";

/**
 * One screen for expired, used up and never existed, so the page never reveals which.
 * `afterLastDownload` is only set when this visitor just used the final download.
 */
export function Gone({ afterLastDownload = false }: { afterLastDownload?: boolean }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 16, rotate: -1 }}
      animate={{ opacity: 1, y: 0, rotate: 0 }}
      transition={{ type: "spring", stiffness: 300, damping: 22 }}
      className={`${dialog} flex flex-col items-start gap-6 p-6 sm:p-10`}
    >
      <motion.span
        className="grid size-16 place-items-center rounded-md border-2 border-black bg-red-300 shadow-[3px_3px_0px_#000]"
        initial={{ rotate: -14, scale: 0.7 }}
        animate={{ rotate: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 220, damping: 12, delay: 0.1 }}
      >
        <Flame size={30} strokeWidth={2.25} />
      </motion.span>
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-5xl font-black uppercase leading-none">
          {afterLastDownload ? "That was the last download." : "This vault is gone."}
        </h1>
        <p className="max-w-[52ch] font-medium">
          {afterLastDownload
            ? "Your files are downloading. The link has now burned and the files are being deleted from storage."
            : "The link has expired, its downloads have been used, or it never existed. Ask the sender for a new link."}
        </p>
      </div>
      <Link
        to="/send"
        className={`inline-flex h-12 items-center rounded-md border-2 border-black px-5 text-sm font-bold transition-shadow hover:shadow-[2px_2px_0px_#000] ${fill.yellow}`}
      >
        Send your own files
      </Link>
    </motion.section>
  );
}
