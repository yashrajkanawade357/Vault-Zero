import { useMutation } from "@tanstack/react-query";
import { Download, LockOpen } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Alert } from "../../components/Alert";
import { Button, TextButton } from "../../components/Button";
import { card } from "../../components/nb";
import { api, startDownloads } from "../../lib/api";
import { isApiError, isGone, messageFor } from "../../lib/errors";
import { formatBytes, plural } from "../../lib/format";
import type { DownloadResponse, UnlockResponse } from "../../lib/types";
import { FileTile } from "../upload/FileList";
import { CountdownRing } from "./CountdownRing";

interface Props {
  token: string;
  session: UnlockResponse;
  remainingMs: number;
  requiresPassword: boolean;
  onDownloaded: (result: DownloadResponse) => void;
  /** Access tokens are single use and short lived; ask for a fresh one. */
  onNeedsUnlock: (reason: string) => void;
  onGone: () => void;
}

const AGAIN = "For safety, each download needs the password again.";
const needsUnlock = (error: unknown) => (error instanceof Error && error.message === "needs-unlock") || (isApiError(error) && error.status === 401);

export function UnlockedView({ token, session, remainingMs, requiresPassword, onDownloaded, onNeedsUnlock, onGone }: Props) {
  const [confirming, setConfirming] = useState(false);
  const [downloadedOnce, setDownloadedOnce] = useState(false);
  const total = session.files.reduce((s, f) => s + f.sizeBytes, 0);
  const last = session.downloadsRemaining === 1;
  const hasToken = Boolean(session.accessToken);

  const download = useMutation({
    mutationFn: async () => {
      let accessToken = session.accessToken;
      // Passwordless vaults can quietly fetch a new access token.
      if (!accessToken && !requiresPassword) accessToken = (await api.unlock(token)).accessToken;
      if (!accessToken) throw new Error("needs-unlock");
      const result = await api.download(token, accessToken);
      await startDownloads(result.files);
      return result;
    },
    onSuccess: (result) => {
      setConfirming(false);
      setDownloadedOnce(true);
      onDownloaded(result);
    },
    onError: (error) => {
      setConfirming(false);
      if (isGone(error)) return onGone();
      if (needsUnlock(error) && requiresPassword) onNeedsUnlock(AGAIN);
    },
  });

  const onClick = () => {
    if (!hasToken && requiresPassword) return onNeedsUnlock(AGAIN);
    if (last && !confirming) return setConfirming(true);
    download.mutate();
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
            {formatBytes(total)} · {session.downloadsRemaining > 0 ? `${plural(session.downloadsRemaining, "download")} left` : "No downloads left"}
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
          </motion.li>
        ))}
      </ul>

      <AnimatePresence>
        {confirming && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="mb-1 mr-1 rounded-md border-2 border-black bg-orange-200 px-4 py-3 text-sm font-medium shadow-[4px_4px_0px_#000]">
              <strong>This is the last download.</strong> The link burns as soon as it starts, so keep this tab open until every file has saved.
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <Alert message={shownError} />

      <div className="flex flex-wrap items-center gap-4">
        <Button color={confirming ? "red" : "lime"} size="lg" onClick={onClick} disabled={download.isPending || session.downloadsRemaining <= 0}>
          <Download size={18} strokeWidth={2.5} />
          {download.isPending ? "Preparing secure links…" : confirming ? "Download and burn the link" : downloadedOnce ? "Download again" : session.files.length > 1 ? "Download all" : "Download"}
        </Button>
        {confirming && <TextButton onClick={() => setConfirming(false)}>Not yet</TextButton>}
        {downloadedOnce && !confirming && <span className="text-sm font-medium">Download started. Each link is valid for 60 seconds.</span>}
      </div>
    </motion.section>
  );
}
