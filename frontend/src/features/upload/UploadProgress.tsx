import { Button } from "../../components/Button";
import { ProgressBar } from "../../components/ProgressBar";
import { formatBytes, formatDuration } from "../../lib/format";
import { FileList } from "./FileList";

export type Stage = "preparing" | "uploading" | "finalizing";

const stageLabel: Record<Stage, string> = {
  preparing: "Preparing a secure upload",
  uploading: "Uploading",
  finalizing: "Locking the vault",
};

interface Props {
  files: File[];
  loaded: number[];
  stage: Stage;
  startedAt: number;
  now: number;
  onCancel: () => void;
}

export function UploadProgress({ files, loaded, stage, startedAt, now, onCancel }: Props) {
  const total = files.reduce((s, f) => s + f.size, 0);
  const sent = loaded.reduce((s, n) => s + n, 0);
  const pct = total ? (sent / total) * 100 : stage === "preparing" ? 0 : 100;
  const elapsed = Math.max(0.001, (now - startedAt) / 1000);
  const speed = stage === "uploading" ? sent / elapsed : 0;
  const eta = speed > 0 ? ((total - sent) / speed) * 1000 : 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3" aria-live="polite">
        <div className="flex items-end justify-between gap-4">
          <span className="eyebrow rounded-md border-2 border-black bg-white px-2 py-1 font-bold">{stageLabel[stage]}</span>
          <span className="font-display text-6xl font-black leading-none tabular-nums">{Math.floor(pct)}%</span>
        </div>
        <ProgressBar value={pct} label="Upload progress" />
        <div className="flex flex-wrap justify-between gap-x-6 gap-y-1 font-mono text-sm font-medium tabular-nums">
          <span>{formatBytes(sent)} of {formatBytes(total)}</span>
          <span>
            {stage === "uploading" && speed > 0 ? `${formatBytes(speed)}/s · ${formatDuration(eta)} left` : stage === "finalizing" ? "Checking every file" : "Waiting for the server"}
          </span>
        </div>
      </div>
      <FileList files={files} progress={loaded} />
      <div>
        <Button color="white" onClick={onCancel} disabled={stage === "finalizing"}>
          Cancel upload
        </Button>
      </div>
    </div>
  );
}
