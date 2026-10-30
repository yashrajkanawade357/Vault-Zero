import { Lock, LockOpen } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useRef, useState } from "react";
import { Alert } from "../../components/Alert";
import { Button } from "../../components/Button";
import { PasswordInput } from "../../components/PasswordInput";
import { Segmented } from "../../components/Segmented";
import { api } from "../../lib/api";
import { ApiError, messageFor } from "../../lib/errors";
import { formatBytes, plural } from "../../lib/format";
import { DOWNLOAD_OPTIONS, EXPIRY_OPTIONS, MAX_FILES, MAX_PASSWORD_LENGTH, MAX_TOTAL_BYTES, type ExpiryMinutes, type MaxDownloads } from "../../lib/limits";
import { useNow } from "../../lib/useNow";
import { Dropzone } from "./Dropzone";
import { FileList, fileKey } from "./FileList";
import { ShareLink } from "./ShareLink";
import { UploadProgress, type Stage } from "./UploadProgress";

type Phase =
  | { kind: "edit" }
  | { kind: "uploading"; stage: Stage; loaded: number[]; startedAt: number }
  | { kind: "done"; shareToken: string; expiresAt: string };

export function UploadPage() {
  const [files, setFiles] = useState<File[]>([]);
  const [expiry, setExpiry] = useState<ExpiryMinutes>(60);
  const [downloads, setDownloads] = useState<MaxDownloads>(1);
  const [usePassword, setUsePassword] = useState(false);
  const [password, setPassword] = useState("");
  const [phase, setPhase] = useState<Phase>({ kind: "edit" });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const now = useNow(phase.kind === "uploading" ? 250 : 60_000);

  const totalBytes = files.reduce((s, f) => s + f.size, 0);
  const overSize = totalBytes > MAX_TOTAL_BYTES;
  const canStart = files.length > 0 && !overSize && (!usePassword || password.length > 0);

  const addFiles = (incoming: File[]) => {
    setError(null);
    setFiles((current) => {
      const seen = new Set(current.map(fileKey));
      const merged = [...current, ...incoming.filter((f) => !seen.has(fileKey(f)))];
      if (merged.length > MAX_FILES) {
        setNotice(`Only ${MAX_FILES} files fit in one vault. The extra ${plural(merged.length - MAX_FILES, "file")} were left out.`);
        return merged.slice(0, MAX_FILES);
      }
      setNotice(null);
      return merged;
    });
  };

  const start = async () => {
    if (!canStart) return;
    setError(null);
    setNotice(null);
    const controller = new AbortController();
    abort.current = controller;
    const loaded = files.map(() => 0);
    const update = (patch: Partial<Extract<Phase, { kind: "uploading" }>>) =>
      setPhase((p) => (p.kind === "uploading" ? { ...p, ...patch } : p));
    setPhase({ kind: "uploading", stage: "preparing", loaded: [...loaded], startedAt: Date.now() });
    try {
      const share = await api.createShare({
        expiryMinutes: expiry,
        maxDownloads: downloads,
        password: usePassword ? password : undefined,
        files: files.map((f) => ({ originalName: f.name, sizeBytes: f.size, mimeType: f.type || undefined })),
      });
      if (controller.signal.aborted) throw new ApiError(0, "ABORTED", "Aborted");
      update({ stage: "uploading", startedAt: Date.now() });
      await Promise.all(
        share.files.map((target, i) =>
          api.uploadFile(files[i], target, (n) => {
            loaded[i] = n;
            update({ loaded: [...loaded] });
          }, controller.signal),
        ),
      );
      update({ stage: "finalizing" });
      const done = await api.completeShare(share.id, share.managementToken);
      setPhase({ kind: "done", shareToken: done.shareToken, expiresAt: done.expiresAt });
    } catch (e) {
      controller.abort();
      setPhase({ kind: "edit" });
      setError(messageFor(e));
    }
  };

  const reset = () => {
    setFiles([]);
    setPassword("");
    setUsePassword(false);
    setError(null);
    setPhase({ kind: "edit" });
  };

  return (
    <AnimatePresence mode="wait">
      {phase.kind === "done" ? (
        <motion.section key="done" {...fade}>
          <ShareLink
            shareToken={phase.shareToken}
            expiresAt={phase.expiresAt}
            expiryMinutes={expiry}
            maxDownloads={downloads}
            hasPassword={usePassword}
            fileCount={files.length}
            onReset={reset}
          />
        </motion.section>
      ) : phase.kind === "uploading" ? (
        <motion.section key="uploading" {...fade} className="flex flex-col gap-6">
          <h1 className="text-3xl font-bold">Sealing your vault</h1>
          <UploadProgress files={files} loaded={phase.loaded} stage={phase.stage} startedAt={phase.startedAt} now={now} onCancel={() => abort.current?.abort()} />
        </motion.section>
      ) : (
        <motion.section key="edit" {...fade} className="flex flex-col gap-8">
          <div className="flex flex-col gap-3">
            <p className="eyebrow text-accent">Zero-trust file drop</p>
            <h1 className="text-4xl sm:text-5xl font-bold leading-[1.05]">Send files that burn after reading.</h1>
            <p className="max-w-[56ch] text-muted">
              Pick how long the link lives and how many times it opens. When either runs out, the files are deleted and the link stops working.
            </p>
          </div>

          <div className="flex flex-col gap-3">
            <Dropzone onFiles={addFiles} compact={files.length > 0} />
            {files.length > 0 && (
              <>
                <FileList files={files} onRemove={(f) => setFiles((fs) => fs.filter((x) => x !== f))} />
                <p className={`font-mono text-xs tabular-nums ${overSize ? "text-danger" : "text-muted"}`}>
                  {plural(files.length, "file")} · {formatBytes(totalBytes)} of {formatBytes(MAX_TOTAL_BYTES)}
                  {overSize && " · remove some files to get under the limit"}
                </p>
              </>
            )}
            {notice && <p className="text-xs text-muted">{notice}</p>}
          </div>

          <div className="grid gap-6 sm:grid-cols-2">
            <Segmented label="Link burns after" value={expiry} options={EXPIRY_OPTIONS} onChange={setExpiry} />
            <Segmented label="Download limit" value={downloads} options={DOWNLOAD_OPTIONS} onChange={setDownloads} />
          </div>

          <div className="flex flex-col gap-3">
            <label className="flex w-fit cursor-pointer items-center gap-3">
              <input type="checkbox" className="peer sr-only" checked={usePassword} onChange={(e) => setUsePassword(e.target.checked)} />
              <span className="relative h-6 w-10 rounded-full bg-surface-2 border border-line transition-colors peer-checked:bg-accent peer-checked:border-accent peer-focus-visible:outline-2 peer-focus-visible:outline-accent">
                <motion.span
                  className="absolute top-0.5 left-0.5 size-4.5 rounded-full bg-surface shadow"
                  animate={{ x: usePassword ? 16 : 0 }}
                  transition={{ type: "spring", stiffness: 600, damping: 35 }}
                />
              </span>
              <span className="flex items-center gap-1.5 text-sm font-medium">
                {usePassword ? <Lock size={15} className="text-accent" /> : <LockOpen size={15} className="text-muted" />}
                Require a password
              </span>
            </label>
            <AnimatePresence initial={false}>
              {usePassword && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                  <div className="flex flex-col gap-1.5 pt-1 sm:max-w-sm">
                    <PasswordInput
                      aria-label="Password"
                      placeholder="Choose a password"
                      value={password}
                      maxLength={MAX_PASSWORD_LENGTH}
                      onChange={(e) => setPassword(e.target.value)}
                      autoFocus
                    />
                    <Strength password={password} />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <Alert message={error} />

          <div className="flex flex-wrap items-center gap-4">
            <Button onClick={start} disabled={!canStart} className="px-6 py-3 text-base">
              <Lock size={17} /> Seal and get link
            </Button>
            {!files.length && <span className="text-sm text-muted">Add at least one file to continue.</span>}
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}

const fade = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: 0.25, ease: [0.22, 1, 0.36, 1] as const },
};

function Strength({ password }: { password: string }) {
  if (!password) return <p className="text-xs text-muted">The receiver types this before seeing anything about the files.</p>;
  const score = [password.length >= 10, /[A-Z]/.test(password) && /[a-z]/.test(password), /\d/.test(password), /[^A-Za-z0-9]/.test(password)].filter(Boolean).length;
  const label = ["Weak", "Weak", "Fair", "Good", "Strong"][score];
  return (
    <div className="flex items-center gap-2" aria-live="polite">
      <div className="flex gap-1">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`h-1 w-6 rounded-full transition-colors ${i < score ? (score >= 3 ? "bg-ok" : "bg-accent") : "bg-surface-2"}`} />
        ))}
      </div>
      <span className="text-xs text-muted">{label}</span>
    </div>
  );
}
