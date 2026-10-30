import { UploadCloud } from "lucide-react";
import { motion } from "motion/react";
import { useRef, useState, type DragEvent, type KeyboardEvent } from "react";
import { formatBytes } from "../../lib/format";
import { MAX_FILE_BYTES, MAX_FILES, MAX_TOTAL_BYTES } from "../../lib/limits";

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
      animate={over ? { x: -4, y: -4, boxShadow: "8px 8px 0px #000" } : { x: 0, y: 0, boxShadow: "0px 0px 0px #000" }}
      whileHover={over ? undefined : { boxShadow: "4px 4px 0px #000" }}
      transition={{ type: "spring", stiffness: 500, damping: 32 }}
      className={`group cursor-pointer rounded-md border-2 border-black ${over ? "border-solid bg-pink-200" : "border-dashed bg-white"} ${compact ? "px-5 py-4" : "px-6 py-12 sm:py-16"}`}
    >
      <div className={`flex items-center gap-4 ${compact ? "" : "flex-col text-center"}`}>
        <motion.span
          animate={over ? { rotate: -8, y: -4 } : { rotate: 0, y: 0 }}
          className={`grid place-items-center rounded-md border-2 border-black ${over ? "bg-orange-300" : "bg-yellow-300"} ${compact ? "size-11" : "size-16 shadow-[3px_3px_0px_#000]"}`}
        >
          <UploadCloud size={compact ? 20 : 28} strokeWidth={2.25} />
        </motion.span>
        <div className="flex flex-col gap-1">
          <span className={`font-display font-black uppercase ${compact ? "text-xl" : "text-3xl"}`}>
            {over ? "Drop it!" : compact ? "Add more files" : "Drop files here"}
          </span>
          <span className="text-sm font-medium">
            {compact ? `Up to ${MAX_FILES} files, ${formatBytes(MAX_FILE_BYTES)} each, ${formatBytes(MAX_TOTAL_BYTES)} total` : `or click to browse · up to ${MAX_FILES} files, ${formatBytes(MAX_FILE_BYTES)} each, ${formatBytes(MAX_TOTAL_BYTES)} total`}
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
