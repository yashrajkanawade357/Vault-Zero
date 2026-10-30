import { useMutation } from "@tanstack/react-query";
import { Download, LockOpen } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Alert } from "../../components/Alert";
import { Button, TextButton } from "../../components/Button";
import { card } from "../../components/nb";
import { downloadFiles } from "../../lib/api";
import { isApiError, isGone, messageFor } from "../../lib/errors";
import { formatBytes, plural } from "../../lib/format";
import type { VaultFile, VaultSession } from "../../lib/types";
import { FileTile } from "../upload/FileList";
import { CountdownRing } from "./CountdownRing";

interface Props {
  token: string;
  session: VaultSession;
  remainingMs: number;
  /** Called with how many downloads the share has left after each file. */
  onDownloaded: (downloadsRemaining: number) => void;
  /** The receiver grant lasts 15 minutes; ask for the password again once it lapses. */
  onNeedsUnlock: (reason: string) => void;
  onGone: () => void;
}

const AGAIN = "Your access timed out. Enter the password again to keep downloading.";
const needsUnlock = (error: unknown) => isApiError(error) && error.status === 401;

export function UnlockedView({ token, session, remainingMs, onDownloaded, onNeedsUnlock, onGone }: Props) {
  const [pending, setPending] = useState<VaultFile[] | null>(null);
  const [downloadedOnce, setDownloadedOnce] = useState(false);
  const total = session.files.reduce((s, f) => s + f.sizeBytes, 0);
  const remaining = session.downloadsRemaining;

  const download = useMutation({
    mutationFn: async (files: VaultFile[]) => {
      let left = remaining;
      setPending(null);
      await downloadFiles(token, files, session.accessToken, () => onDownloaded(--left));
    },
    onSuccess: () => setDownloadedOnce(true),
    onError: (error) => {
      if (isGone(error)) return onGone();
      if (needsUnlock(error) && session.accessToken) onNeedsUnlock(AGAIN);
    },
  });

  // Each file is one download, so a last-download warning is due when this click would use up the rest.
  const start = (files: VaultFile[]) => {
    if (files.length >= remaining && pending?.length !== files.length) return setPending(files);
    download.mutate(files);
  };

  const shownError = download.error && !isGone(download.error) && !needsUnlock(download.error) ? messageFor(download.error) : null;

  return (
    <motion.section
      initial={{ opacity: 0, y: 24, rotate: 1 }}
      animate={{ opacity: 1, y: 0, rotate: 0 }}
      exit={{ opacity: 0, scale: 1.05, rotate: -2, filter: "grayscale(1) blur(6px)", transition: { duration: 0.6 } }}
      transition={{ type: "spring", stiffness: 260, damping: 24 }}
      className="flex flex-col gap-8"
    >
      <div className="flex flex-col-reverse gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col items-start gap-3">
          <span className="eyebrow flex items-center gap-1.5 rounded-md border-2 border-black bg-lime-300 px-2 py-1 font-bold shadow-[2px_2px_0px_#000]">
            <LockOpen size={14} strokeWidth={2.5} /> Vault open
          </span>
          <h1 className="font-display text-5xl font-black uppercase leading-none sm:text-6xl">{plural(session.files.length, "file")} waiting for you</h1>
          <p className="font-mono text-sm font-medium tabular-nums">
            {formatBytes(total)} · {remaining > 0 ? `${plural(remaining, "download")} left` : "No downloads left"}
          </p>
        </div>
        <CountdownRing remainingMs={remainingMs} />
      </div>

      <ul className={`${card} flex flex-col divide-y-2 divide-black overflow-hidden`}>
        {session.files.map((file, i) => (
          <motion.li
            key={file.id}
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.15 + i * 0.06, type: "spring", stiffness: 400, damping: 30 }}
            className="flex items-center gap-3 px-4 py-3"
          >
            <FileTile name={file.originalName} type={file.mimeType} />
            <p className="min-w-0 flex-1 truncate text-sm font-bold" title={file.originalName}>{file.originalName}</p>
            <span className="font-mono text-sm font-medium tabular-nums">{formatBytes(file.sizeBytes)}</span>
            {session.files.length > 1 && (
              <button
                type="button"
                onClick={() => start([file])}
                disabled={download.isPending || remaining <= 0}
                className="grid size-9 place-items-center rounded-md border-2 border-black bg-lime-200 transition-shadow hover:bg-lime-300 hover:shadow-[2px_2px_0px_#000] disabled:opacity-50"
                aria-label={`Download ${file.originalName}`}
              >
                <Download size={16} strokeWidth={2.5} />
              </button>
            )}
          </motion.li>
        ))}
      </ul>

      <AnimatePresence>
        {pending && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="mb-1 mr-1 rounded-md border-2 border-black bg-orange-200 px-4 py-3 text-sm font-medium shadow-[4px_4px_0px_#000]">
              <strong>This uses up the last {plural(remaining, "download")}.</strong> Every file counts as one download, and the vault closes when they run out. Keep this tab open until everything has saved.
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <Alert message={shownError} />

      <div className="flex flex-wrap items-center gap-4">
        <Button color={pending ? "red" : "lime"} size="lg" onClick={() => start(pending ?? session.files)} disabled={download.isPending || remaining <= 0}>
          <Download size={18} strokeWidth={2.5} />
          {download.isPending ? "Downloading…" : pending ? "Download and close the vault" : session.files.length > 1 ? "Download all" : downloadedOnce ? "Download again" : "Download"}
        </Button>
        {pending && <TextButton onClick={() => setPending(null)}>Not yet</TextButton>}
        {downloadedOnce && !pending && <span className="text-sm font-medium">Saved to your downloads folder.</span>}
      </div>
    </motion.section>
  );
}
