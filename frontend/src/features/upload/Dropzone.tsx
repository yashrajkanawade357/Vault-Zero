import { UploadCloud } from "lucide-react";
import { motion } from "motion/react";
import { useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import { formatBytes } from "../../lib/format";
import { MAX_FILES, MAX_TOTAL_BYTES } from "../../lib/limits";

export function Dropzone({ onFiles, compact }: { onFiles: (files: File[]) => void; compact: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const depth = useRef(0);

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    depth.current = 0;
    setOver(false);
    const files = [...event.dataTransfer.files].filter((f) => f.size > 0 || f.type !== "");
    if (files.length) onFiles(files);
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      input.current?.click();
    }
  };

  return (
    <motion.div
      role="button"
      tabIndex={0}
      aria-label="Add files: drop them here or press Enter to browse"
      onClick={() => input.current?.click()}
      onKeyDown={onKey}
      onDragEnter={(e) => {
        e.preventDefault();
        depth.current++;
        setOver(true);
      }}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={() => {
        depth.current = Math.max(0, depth.current - 1);
        if (depth.current === 0) setOver(false);
      }}
      onDrop={onDrop}
      animate={{ scale: over ? 1.015 : 1 }}
      transition={{ type: "spring", stiffness: 400, damping: 30 }}
      className={`group relative cursor-pointer overflow-hidden rounded-2xl border-2 border-dashed transition-colors ${
        over ? "border-accent bg-accent-soft" : "border-line bg-surface hover:border-muted"
      } ${compact ? "px-5 py-5" : "px-6 py-12 sm:py-16"}`}
    >
      {over && (
        <motion.span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-2xl border-2 border-accent"
          initial={{ opacity: 0.6, scale: 1 }}
          animate={{ opacity: 0, scale: 1.04 }}
          transition={{ duration: 1.1, repeat: Infinity, ease: "easeOut" }}
        />
      )}
      <div className={`flex items-center gap-4 ${compact ? "" : "flex-col text-center"}`}>
        <motion.span
          animate={{ y: over ? -4 : 0 }}
          className={`grid place-items-center rounded-full ${over ? "bg-accent text-accent-fg" : "bg-surface-2 text-muted group-hover:text-fg"} ${compact ? "size-10" : "size-14"}`}
        >
          <UploadCloud size={compact ? 18 : 24} />
        </motion.span>
        <div className="flex flex-col gap-1">
          <span className={`font-semibold ${compact ? "text-sm" : "text-base"}`}>
            {over ? "Drop to add" : compact ? "Add more files" : "Drop files here, or click to browse"}
          </span>
          <span className="text-xs text-muted">
            Up to {MAX_FILES} files, {formatBytes(MAX_TOTAL_BYTES)} in total
          </span>
        </div>
      </div>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          if (files.length) onFiles(files);
          e.target.value = "";
        }}
      />
    </motion.div>
  );
}
