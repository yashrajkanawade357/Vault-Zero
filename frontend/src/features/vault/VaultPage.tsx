import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useParams } from "react-router";
import { Alert } from "../../components/Alert";
import { Button } from "../../components/Button";
import { api } from "../../lib/api";
import { isGone, messageFor } from "../../lib/errors";
import type { UnlockResponse } from "../../lib/types";
import { useNow } from "../../lib/useNow";
import { Gone } from "./Gone";
import { LockScreen } from "./LockScreen";
import { UnlockedView } from "./UnlockedView";

type GoneState = null | "gone" | "after-last-download";

export function VaultPage() {
  const { token = "" } = useParams();
  // Remount per token so one vault's unlocked session can never show under another link.
  return <Vault key={token} token={token} />;
}

function Vault({ token }: { token: string }) {
  const [session, setSession] = useState<UnlockResponse | null>(null);
  const [gone, setGone] = useState<GoneState>(null);
  const [lockNote, setLockNote] = useState<string>();
  const [autoError, setAutoError] = useState<unknown>(null);
  const autoStarted = useRef(false);
  const now = useNow(1000);

  const status = useQuery({ queryKey: ["vault", token], queryFn: () => api.getVault(token), staleTime: Infinity });

  // Vaults without a password open straight away; the same /unlock call keeps one flow.
  useEffect(() => {
    if (!status.data || status.data.requiresPassword || session || autoStarted.current) return;
    autoStarted.current = true;
    api.unlock(token).then(setSession, (error) => (isGone(error) ? setGone("gone") : setAutoError(error)));
  }, [status.data, session, token]);

  const remainingMs = session ? new Date(session.expiresAt).getTime() - now : Infinity;
  useEffect(() => {
    if (session && remainingMs <= 0 && !gone) setGone("gone");
  }, [remainingMs, session, gone]);

  let view: ReactNode;
  let key: string;
  if (gone || (status.error && isGone(status.error))) {
    key = "gone";
    view = <Gone afterLastDownload={gone === "after-last-download"} />;
  } else if (status.error || autoError) {
    key = "error";
    view = (
      <div className="flex flex-col gap-4">
        <Alert message={messageFor(status.error ?? autoError)} />
        <div><Button color="white" onClick={() => window.location.reload()}>Try again</Button></div>
      </div>
    );
  } else if (session) {
    key = "open";
    view = (
      <UnlockedView
        token={token}
        session={session}
        remainingMs={remainingMs}
        requiresPassword={Boolean(status.data?.requiresPassword)}
        onDownloaded={(result) => {
          if (result.downloadsRemaining <= 0) setGone("after-last-download");
          else setSession({ ...session, accessToken: "", downloadsRemaining: result.downloadsRemaining });
        }}
        onNeedsUnlock={(reason) => {
          setLockNote(reason);
          setSession(null);
        }}
        onGone={() => setGone("gone")}
      />
    );
  } else if (status.data?.requiresPassword) {
    key = "locked";
    view = <LockScreen token={token} note={lockNote} onUnlocked={setSession} onGone={() => setGone("gone")} />;
  } else {
    key = "loading";
    view = <Opening />;
  }

  return (
    <AnimatePresence mode="wait">
      <motion.div key={key}>{view}</motion.div>
    </AnimatePresence>
  );
}

function Opening() {
  return (
    <div className="flex items-center gap-3 py-10 font-display text-2xl font-black uppercase" aria-live="polite">
      <motion.span
        className="size-5 rounded-sm border-2 border-black bg-orange-300"
        animate={{ rotate: [0, 90, 180, 270, 360] }}
        transition={{ duration: 1.2, repeat: Infinity, ease: "linear" }}
      />
      Opening the vault…
    </div>
  );
}
