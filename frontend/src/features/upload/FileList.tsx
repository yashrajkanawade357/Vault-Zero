import { FileArchive, FileAudio, FileImage, FileText, FileVideo, File as FileIcon, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { formatBytes } from "../../lib/format";

export const fileKey = (f: File) => `${f.name}:${f.size}:${f.lastModified}`;

function iconFor(file: { name: string; type?: string | null }) {
  const type = file.type ?? "";
  if (type.startsWith("image/")) return FileImage;
  if (type.startsWith("video/")) return FileVideo;
  if (type.startsWith("audio/")) return FileAudio;
  if (/zip|rar|7z|tar|gzip/.test(type) || /\.(zip|rar|7z|tar|gz)$/i.test(file.name)) return FileArchive;
  if (type.startsWith("text/") || /pdf|document|sheet/.test(type)) return FileText;
  return FileIcon;
}

export function FileTypeIcon({ name, type, size = 18 }: { name: string; type?: string | null; size?: number }) {
  const Icon = iconFor({ name, type });
  return <Icon size={size} />;
}

interface Props {
  files: File[];
  onRemove?: (file: File) => void;
  /** Bytes sent per file, while uploading. */
  progress?: number[];
}

export function FileList({ files, onRemove, progress }: Props) {
  return (
    <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
      <AnimatePresence initial={false}>
        {files.map((file, i) => {
          const sent = progress?.[i] ?? 0;
          const pct = file.size ? Math.min(100, (sent / file.size) * 100) : progress ? 100 : 0;
          return (
            <motion.li
              key={fileKey(file)}
              layout
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="relative"
            >
              <div className="flex items-center gap-3 px-4 py-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-surface-2 text-muted">
                  <FileTypeIcon name={file.name} type={file.type} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium" title={file.name}>{file.name}</p>
                  <p className="font-mono text-xs text-muted tabular-nums">
                    {progress ? `${formatBytes(sent)} of ${formatBytes(file.size)}` : formatBytes(file.size)}
                  </p>
                </div>
                {progress ? (
                  <span className="font-mono text-xs tabular-nums text-muted w-10 text-right">{Math.floor(pct)}%</span>
                ) : (
                  onRemove && (
                    <button
                      type="button"
                      onClick={() => onRemove(file)}
                      className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-fg"
                      aria-label={`Remove ${file.name}`}
                    >
                      <X size={16} />
                    </button>
                  )
                )}
              </div>
              {progress && (
                <motion.span
                  aria-hidden
                  className="absolute bottom-0 left-0 h-0.5 bg-accent"
                  initial={false}
                  animate={{ width: `${pct}%` }}
                  transition={{ type: "spring", stiffness: 120, damping: 24 }}
                />
              )}
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}
