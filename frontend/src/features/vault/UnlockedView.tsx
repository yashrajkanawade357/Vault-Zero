import { useMutation } from "@tanstack/react-query";
import { Download, LockOpen } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Alert } from "../../components/Alert";
import { Button } from "../../components/Button";
import { api, startDownloads } from "../../lib/api";
import { isApiError, isGone, messageFor } from "../../lib/errors";
import { formatBytes, plural } from "../../lib/format";
import type { DownloadResponse, UnlockResponse } from "../../lib/types";
import { FileTypeIcon } from "../upload/FileList";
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
      if ((error instanceof Error && error.message === "needs-unlock") || (isApiError(error) && error.status === 401)) {
        if (requiresPassword) onNeedsUnlock("For safety, each download needs the password again.");
      }
    },
  });

  const onClick = () => {
    if (!hasToken && requiresPassword) return onNeedsUnlock("For safety, each download needs the password again.");
    if (last && !confirming) return setConfirming(true);
    download.mutate();
  };

  return (
    <motion.section
      initial={{ opacity: 0, scale: 0.97, filter: "blur(6px)" }}
      animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
      exit={{ opacity: 0, scale: 1.04, filter: "blur(10px) saturate(0)", transition: { duration: 0.7 } }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-col gap-8"
    >
      <div className="flex flex-col-reverse gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2">
          <p className="eyebrow flex items-center gap-1.5 text-ok"><LockOpen size={13} /> Vault open</p>
          <h1 className="text-3xl sm:text-4xl font-bold">{plural(session.files.length, "file")} waiting for you</h1>
          <p className="font-mono text-sm text-muted tabular-nums">
            {formatBytes(total)} · {session.downloadsRemaining > 0 ? `${plural(session.downloadsRemaining, "download")} left` : "No downloads left"}
          </p>
        </div>
        <CountdownRing remainingMs={remainingMs} />
      </div>

      <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
        {session.files.map((file, i) => (
          <motion.li
            key={file.id}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.15 + i * 0.05 }}
            className="flex items-center gap-3 px-4 py-3"
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface-2 text-muted">
              <FileTypeIcon name={file.originalName} type={file.mimeType} />
            </span>
            <p className="min-w-0 flex-1 truncate text-sm font-medium" title={file.originalName}>{file.originalName}</p>
            <span className="font-mono text-xs text-muted tabular-nums">{formatBytes(file.sizeBytes)}</span>
          </motion.li>
        ))}
      </ul>

      <AnimatePresence>
        {confirming && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="rounded-xl border border-accent/40 bg-accent-soft px-4 py-3 text-sm">
              <strong>This is the last download.</strong> The link burns as soon as it starts, so keep this tab open until every file has saved.
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <Alert message={download.error && !isGone(download.error) && !(isApiError(download.error) && download.error.status === 401) && !(download.error instanceof Error && download.error.message === "needs-unlock") ? messageFor(download.error) : null} />

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={onClick} disabled={download.isPending || session.downloadsRemaining <= 0} className="px-6 py-3 text-base">
          <Download size={17} />
          {download.isPending ? "Preparing secure links…" : confirming ? "Download and burn the link" : downloadedOnce ? "Download again" : session.files.length > 1 ? "Download all" : "Download"}
        </Button>
        {confirming && (
          <Button variant="ghost" onClick={() => setConfirming(false)}>Not yet</Button>
        )}
        {downloadedOnce && !confirming && <span className="text-sm text-muted">Download started. Each link is valid for 60 seconds.</span>}
      </div>
    </motion.section>
  );
}
