import { AlertTriangle } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

/** Snackbar-style message from the library, in red. */
export function Alert({ message }: { message: string | null }) {
  return (
    <AnimatePresence initial={false}>
      {message && (
        <motion.div
          key={message}
          role="alert"
          initial={{ opacity: 0, x: -6 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0 }}
          className="flex items-start gap-2.5 rounded-md border-2 border-black bg-red-200 px-4 py-3 text-sm font-bold shadow-[2px_2px_0px_#000]"
        >
          <AlertTriangle size={18} className="mt-px shrink-0" />
          <span>{message}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
