import { useMutation } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { motion, useAnimationControls } from "motion/react";
import { useEffect, useState, type FormEvent } from "react";
import { Alert } from "../../components/Alert";
import { Button } from "../../components/Button";
import { PasswordInput } from "../../components/PasswordInput";
import { dialog } from "../../components/nb";
import { openVault } from "../../lib/api";
import { isApiError, messageFor } from "../../lib/errors";
import type { VaultSession } from "../../lib/types";
import { useNow } from "../../lib/useNow";

interface Props {
  token: string;
  note?: string;
  onUnlocked: (session: VaultSession) => void;
  onGone: () => void;
}

export function LockScreen({ token, note, onUnlocked, onGone }: Props) {
  const [password, setPassword] = useState("");
  const [lockedUntil, setLockedUntil] = useState(0);
  const now = useNow(1000);
  const shake = useAnimationControls();
  const locked = lockedUntil > now;

  const unlock = useMutation({
    mutationFn: () => openVault(token, password),
    onSuccess: onUnlocked,
    onError: (error) => {
      if (!isApiError(error)) return;
      if (error.status === 404 || error.status === 410 || error.code === "VAULT_GONE") return onGone();
      if (error.status === 429) setLockedUntil(Date.now() + (error.retryAfter ?? 60) * 1000);
      if (error.status === 401) {
        setPassword("");
        shake.start({ x: [0, -12, 12, -8, 8, -3, 0], transition: { duration: 0.42 } });
      }
    },
  });

  useEffect(() => {
    if (!locked && unlock.error && isApiError(unlock.error) && unlock.error.status === 429) unlock.reset();
  }, [locked, unlock]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (password && !locked && !unlock.isPending) unlock.mutate();
  };

  const error = locked
    ? `Too many attempts. Try again in ${Math.ceil((lockedUntil - now) / 1000)}s.`
    : unlock.error
      ? messageFor(unlock.error)
      : null;

  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ type: "spring", stiffness: 320, damping: 26 }}
      className="mx-auto max-w-md"
    >
      <motion.div animate={shake} className={`${dialog} flex flex-col gap-6 p-6 sm:p-8`}>
        <div className="flex items-center gap-4">
          <motion.span
            className="grid size-14 shrink-0 place-items-center rounded-md border-2 border-black bg-yellow-300 shadow-[3px_3px_0px_#000]"
            animate={unlock.isPending ? { rotate: [0, -8, 8, 0] } : { rotate: 0 }}
            transition={unlock.isPending ? { duration: 0.5, repeat: Infinity } : undefined}
          >
            <Lock size={26} strokeWidth={2.5} />
          </motion.span>
          <div>
            <p className="eyebrow font-bold">Locked vault</p>
            <h1 className="font-display text-4xl font-black uppercase leading-none">Enter the password</h1>
          </div>
        </div>
        <p className="font-medium">{note ?? "The sender locked this vault. File names and sizes stay hidden until the password is right."}</p>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <PasswordInput
            aria-label="Password"
            placeholder="Password"
            autoComplete="off"
            autoFocus
            value={password}
            disabled={locked}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Alert message={error} />
          <Button type="submit" color="pink" size="lg" disabled={!password || locked || unlock.isPending} className="w-full">
            {unlock.isPending ? "Checking…" : "Unlock"}
          </Button>
        </form>
      </motion.div>
    </motion.section>
  );
}
