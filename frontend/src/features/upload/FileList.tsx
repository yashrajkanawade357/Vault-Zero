import { FileArchive, FileAudio, FileImage, FileText, FileVideo, File as FileIcon, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { card } from "../../components/nb";
import { formatBytes } from "../../lib/format";

export const fileKey = (f: File) => `${f.name}:${f.size}:${f.lastModified}`;

function kindOf(file: { name: string; type?: string | null }) {
  const type = file.type ?? "";
  if (type.startsWith("image/")) return { Icon: FileImage, tile: "bg-pink-200" };
  if (type.startsWith("video/")) return { Icon: FileVideo, tile: "bg-violet-200" };
  if (type.startsWith("audio/")) return { Icon: FileAudio, tile: "bg-violet-200" };
  if (/zip|rar|7z|tar|gzip/.test(type) || /\.(zip|rar|7z|tar|gz)$/i.test(file.name)) return { Icon: FileArchive, tile: "bg-orange-200" };
  if (type.startsWith("text/") || /pdf|document|sheet/.test(type)) return { Icon: FileText, tile: "bg-cyan-200" };
  return { Icon: FileIcon, tile: "bg-lime-200" };
}

export function FileTile({ name, type }: { name: string; type?: string | null }) {
  const { Icon, tile } = kindOf({ name, type });
  return (
    <span className={`grid size-10 shrink-0 place-items-center rounded-md border-2 border-black ${tile}`}>
      <Icon size={18} strokeWidth={2.25} />
    </span>
  );
}

interface Props {
  files: File[];
  onRemove?: (file: File) => void;
  /** Bytes sent per file, while uploading. */
  progress?: number[];
}

export function FileList({ files, onRemove, progress }: Props) {
  return (
    <ul className={`${card} flex flex-col divide-y-2 divide-black overflow-hidden`}>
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
              exit={{ opacity: 0, height: 0, transition: { duration: 0.18 } }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="relative overflow-hidden"
            >
              {progress && (
                // Yellow, because no file-type tile uses it, so icons stay visible on top.
                <motion.span
                  aria-hidden
                  className={`absolute inset-y-0 left-0 bg-yellow-300 ${pct > 0 && pct < 100 ? "border-r-2 border-black" : ""}`}
                  initial={false}
                  animate={{ width: `${pct}%` }}
                  transition={{ type: "spring", stiffness: 120, damping: 24 }}
                />
              )}
              <div className="relative flex items-center gap-3 px-4 py-3">
                <FileTile name={file.name} type={file.type} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold" title={file.name}>{file.name}</p>
                  <p className="font-mono text-xs tabular-nums">
                    {progress ? `${formatBytes(sent)} of ${formatBytes(file.size)}` : formatBytes(file.size)}
                  </p>
                </div>
                {progress ? (
                  <span className="w-12 text-right font-mono text-sm font-bold tabular-nums">{Math.floor(pct)}%</span>
                ) : (
                  onRemove && (
                    <button
                      type="button"
                      onClick={() => onRemove(file)}
                      className="grid size-9 place-items-center rounded-md border-2 border-black bg-red-200 transition-shadow hover:bg-red-300 hover:shadow-[2px_2px_0px_#000] active:bg-red-400"
                      aria-label={`Remove ${file.name}`}
                    >
                      <X size={16} strokeWidth={2.5} />
                    </button>
                  )
                )}
              </div>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}
