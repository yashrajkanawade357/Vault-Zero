import { Check, Copy, Download, KeyRound, Timer } from "lucide-react";
import { motion } from "motion/react";
import { useRef, useState, type ReactNode } from "react";
import { Button } from "../../components/Button";
import { input } from "../../components/nb";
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
      <div className="flex items-center gap-5">
        <SuccessMark />
        <div>
          <h1 className="font-display text-5xl font-black uppercase leading-none">Vault sealed</h1>
          <p className="mt-1 font-medium">{plural(fileCount, "file")} ready. Send this link to the person who needs it.</p>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="share-url" className="eyebrow">Share link</label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input id="share-url" ref={field} readOnly value={url} onFocus={(e) => e.target.select()} className={`${input} min-w-0 flex-1 font-mono`} />
          <Button color={copied ? "lime" : "yellow"} onClick={copy} className="sm:w-36">
            {copied ? <Check size={18} strokeWidth={3} /> : <Copy size={16} strokeWidth={2.5} />}
            {copied ? "Copied!" : "Copy link"}
          </Button>
        </div>
        {hasPassword && <p className="text-sm font-medium">Share the password separately, for example by phone or a different app.</p>}
      </div>

      <ul className="grid gap-4 sm:grid-cols-3">
        <Rule tone="bg-violet-200" icon={<Timer size={18} strokeWidth={2.5} />} title={`Burns in ${expiryLabel}`} detail={`At ${at} today`} />
        <Rule tone="bg-cyan-200" icon={<Download size={18} strokeWidth={2.5} />} title={plural(maxDownloads, "download")} detail={maxDownloads === 1 ? "One-time view" : "Then it's gone"} />
        <Rule tone="bg-pink-200" icon={<KeyRound size={18} strokeWidth={2.5} />} title={hasPassword ? "Password locked" : "No password"} detail={hasPassword ? "Asked before anything shows" : "Anyone with the link"} />
      </ul>

      <div>
        <Button color="white" onClick={onReset}>Send another</Button>
      </div>
    </div>
  );
}

function Rule({ tone, icon, title, detail }: { tone: string; icon: ReactNode; title: string; detail: string }) {
  return (
    <li className={`flex items-start gap-3 rounded-md border-2 border-black px-4 py-3 shadow-[4px_4px_0px_#000] ${tone}`}>
      <span className="mt-0.5">{icon}</span>
      <span className="flex flex-col">
        <span className="text-sm font-bold">{title}</span>
        <span className="text-xs font-medium">{detail}</span>
      </span>
    </li>
  );
}

function SuccessMark() {
  return (
    <motion.div
      aria-hidden
      className="grid size-16 shrink-0 place-items-center rounded-md border-2 border-black bg-lime-300"
      initial={{ scale: 0.4, rotate: -20, boxShadow: "0px 0px 0px #000" }}
      animate={{ scale: 1, rotate: 0, boxShadow: "5px 5px 0px #000" }}
      transition={{ type: "spring", stiffness: 300, damping: 16 }}
    >
      <svg width="34" height="34" viewBox="0 0 34 34">
        <motion.path
          d="M7 18 l7 7 l14 -15"
          fill="none"
          stroke="#000"
          strokeWidth="4.5"
          strokeLinecap="square"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ delay: 0.2, duration: 0.35, ease: "easeOut" }}
        />
      </svg>
    </motion.div>
  );
}
