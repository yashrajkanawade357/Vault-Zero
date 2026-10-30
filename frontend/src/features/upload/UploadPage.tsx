import { Lock, LockOpen } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useRef, useState } from "react";
import { Alert } from "../../components/Alert";
import { Button } from "../../components/Button";
import { PasswordInput } from "../../components/PasswordInput";
import { Segmented } from "../../components/Segmented";
import { ToggleSwitch } from "../../components/ToggleSwitch";
import { api } from "../../lib/api";
import { ApiError, messageFor } from "../../lib/errors";
import { formatBytes, plural } from "../../lib/format";
import { DOWNLOAD_OPTIONS, EXPIRY_OPTIONS, MAX_FILE_BYTES, MAX_FILES, MAX_PASSWORD_LENGTH, MAX_TOTAL_BYTES, type ExpiryMinutes, type MaxDownloads } from "../../lib/limits";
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
    const tooBig = incoming.filter((f) => f.size > MAX_FILE_BYTES);
    const accepted = incoming.filter((f) => f.size <= MAX_FILE_BYTES);
    const sizeNote = tooBig.length
      ? `${tooBig.length === 1 ? tooBig[0].name : plural(tooBig.length, "file")} ${tooBig.length === 1 ? "is" : "are"} over ${formatBytes(MAX_FILE_BYTES)}, the limit for one file, so ${tooBig.length === 1 ? "it was" : "they were"} left out.`
      : null;
    setFiles((current) => {
      const seen = new Set(current.map(fileKey));
      const merged = [...current, ...accepted.filter((f) => !seen.has(fileKey(f)))];
      if (merged.length > MAX_FILES) {
        setNotice(`Only ${MAX_FILES} files fit in one vault. The extra ${plural(merged.length - MAX_FILES, "file")} were left out.`);
        return merged.slice(0, MAX_FILES);
      }
      setNotice(sizeNote);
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
        <motion.section key="done" {...enter}>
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
        <motion.section key="uploading" {...enter} className="flex flex-col gap-6">
          <h1 className="font-display text-5xl font-black uppercase leading-none">Sealing your vault</h1>
          <UploadProgress files={files} loaded={phase.loaded} stage={phase.stage} startedAt={phase.startedAt} now={now} onCancel={() => abort.current?.abort()} />
        </motion.section>
      ) : (
        <motion.section key="edit" {...enter} className="flex flex-col gap-9">
          <div className="flex flex-col items-start gap-4">
            <span className="eyebrow -rotate-2 rounded-md border-2 border-black bg-orange-300 px-2.5 py-1 font-bold shadow-[2px_2px_0px_#000]">
              Zero-trust file drop
            </span>
            <h1 className="font-display text-6xl font-black uppercase leading-[0.9] tracking-tight sm:text-7xl">
              Send files that
              {/* Own line, so no stray space starts the highlight and it can't cover the line above. */}
              <span className="mt-3 block w-fit rounded-md border-2 border-black bg-white px-3 pb-1 pt-2 shadow-[4px_4px_0px_#000]">
                burn after reading.
              </span>
            </h1>
            <p className="max-w-[56ch] text-base font-medium">
              Pick how long the link lives and how many times it opens. When either runs out, the files are deleted and the link stops working.
            </p>
          </div>

          <div className="flex flex-col gap-4">
            <Dropzone onFiles={addFiles} compact={files.length > 0} />
            {files.length > 0 && (
              <>
                <FileList files={files} onRemove={(f) => setFiles((fs) => fs.filter((x) => x !== f))} />
                <p className={`w-fit rounded-md font-mono text-sm font-medium tabular-nums ${overSize ? "border-2 border-black bg-red-200 px-2 py-1" : ""}`}>
                  {plural(files.length, "file")} · {formatBytes(totalBytes)} of {formatBytes(MAX_TOTAL_BYTES)}
                  {overSize && " · remove some files to get under the limit"}
                </p>
              </>
            )}
            {notice && <p className="text-sm font-medium">{notice}</p>}
          </div>

          <div className="grid gap-6 sm:grid-cols-2">
            <Segmented label="Link burns after" value={expiry} options={EXPIRY_OPTIONS} onChange={setExpiry} color="violet" />
            <Segmented label="Download limit" value={downloads} options={DOWNLOAD_OPTIONS} onChange={setDownloads} color="cyan" />
          </div>

          <div className="flex flex-col gap-3">
            <ToggleSwitch checked={usePassword} onChange={setUsePassword}>
              {usePassword ? <Lock size={16} strokeWidth={2.5} /> : <LockOpen size={16} strokeWidth={2.5} />}
              Require a password
            </ToggleSwitch>
            <AnimatePresence initial={false}>
              {usePassword && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                  <div className="flex flex-col gap-2 pb-1 pr-1 pt-1 sm:max-w-sm">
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
            <Button color="orange" size="lg" onClick={start} disabled={!canStart}>
              <Lock size={18} strokeWidth={2.5} /> Seal and get link
            </Button>
            {!files.length && <span className="text-sm font-medium">Add at least one file to continue.</span>}
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}

const enter = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -12 },
  transition: { type: "spring", stiffness: 380, damping: 30 } as const,
};

function Strength({ password }: { password: string }) {
  if (!password) return <p className="text-sm font-medium">The receiver types this before seeing anything about the files.</p>;
  const score = [password.length >= 10, /[A-Z]/.test(password) && /[a-z]/.test(password), /\d/.test(password), /[^A-Za-z0-9]/.test(password)].filter(Boolean).length;
  const label = ["Weak", "Weak", "Fair", "Good", "Strong"][score];
  const fillColor = score >= 3 ? "bg-lime-300" : score === 2 ? "bg-yellow-300" : "bg-red-300";
  return (
    <div className="flex items-center gap-2" aria-live="polite">
      <div className="flex gap-1">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`h-3 w-7 rounded-sm border-2 border-black transition-colors ${i < score ? fillColor : "bg-white"}`} />
        ))}
      </div>
      <span className="text-sm font-bold">{label}</span>
    </div>
  );
}
