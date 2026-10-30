import { Check, Copy, Download, KeyRound, Timer } from "lucide-react";
import { motion } from "motion/react";
import { useRef, useState, type ReactNode } from "react";
import { Button } from "../../components/Button";
import { plural } from "../../lib/format";
import { EXPIRY_OPTIONS } from "../../lib/limits";

interface Props {
  shareToken: string;
  expiresAt: string;
  expiryMinutes: number;
  maxDownloads: number;
  hasPassword: boolean;
  fileCount: number;
  onReset: () => void;
}

export function ShareLink({ shareToken, expiresAt, expiryMinutes, maxDownloads, hasPassword, fileCount, onReset }: Props) {
  const url = `${window.location.origin}/vault/${shareToken}`;
  const field = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const expiryLabel = EXPIRY_OPTIONS.find((o) => o.value === expiryMinutes)?.label ?? `${expiryMinutes} min`;
  const at = new Date(expiresAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      field.current?.select();
    }
  };

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-center gap-4">
        <SuccessMark />
        <div>
          <h1 className="text-3xl font-bold">Vault sealed</h1>
          <p className="text-muted">{plural(fileCount, "file")} ready. Send this link to the person who needs it.</p>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="share-url" className="eyebrow text-muted">Share link</label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="share-url"
            ref={field}
            readOnly
            value={url}
            onFocus={(e) => e.target.select()}
            className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3.5 py-2.5 font-mono text-sm outline-none focus:border-accent"
          />
          <Button onClick={copy} className="sm:w-32">
            {copied ? <Check size={16} /> : <Copy size={16} />}
            {copied ? "Copied" : "Copy link"}
          </Button>
        </div>
        {hasPassword && <p className="text-xs text-muted">Share the password separately, for example by phone or a different app.</p>}
      </div>

      <ul className="grid gap-3 sm:grid-cols-3">
        <Rule icon={<Timer size={16} />} title={`Burns in ${expiryLabel}`} detail={`At ${at} today`} />
        <Rule icon={<Download size={16} />} title={plural(maxDownloads, "download")} detail={maxDownloads === 1 ? "One-time view" : "Then it's gone"} />
        <Rule icon={<KeyRound size={16} />} title={hasPassword ? "Password locked" : "No password"} detail={hasPassword ? "Asked before anything shows" : "Anyone with the link"} />
      </ul>

      <div>
        <Button variant="secondary" onClick={onReset}>Send another</Button>
      </div>
    </div>
  );
}

function Rule({ icon, title, detail }: { icon: ReactNode; title: string; detail: string }) {
  return (
    <li className="flex items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3">
      <span className="mt-0.5 text-accent">{icon}</span>
      <span className="flex flex-col">
        <span className="text-sm font-semibold">{title}</span>
        <span className="text-xs text-muted">{detail}</span>
      </span>
    </li>
  );
}

function SuccessMark() {
  return (
    <motion.svg width="56" height="56" viewBox="0 0 56 56" aria-hidden initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 18 }}>
      <circle cx="28" cy="28" r="26" className="fill-ok-soft" />
      <motion.path
        d="M17 29 l7 7 l15 -16"
        fill="none"
        className="stroke-ok"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ delay: 0.15, duration: 0.45, ease: "easeOut" }}
      />
    </motion.svg>
  );
}
