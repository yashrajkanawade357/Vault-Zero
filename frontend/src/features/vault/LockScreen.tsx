import { useMutation } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { motion, useAnimationControls } from "motion/react";
import { useEffect, useState, type FormEvent } from "react";
import { Alert } from "../../components/Alert";
import { Button } from "../../components/Button";
import { PasswordInput } from "../../components/PasswordInput";
import { api } from "../../lib/api";
import { isApiError, messageFor } from "../../lib/errors";
import type { UnlockResponse } from "../../lib/types";
import { useNow } from "../../lib/useNow";

interface Props {
  token: string;
  note?: string;
  onUnlocked: (session: UnlockResponse) => void;
  onGone: () => void;
}

export function LockScreen({ token, note, onUnlocked, onGone }: Props) {
  const [password, setPassword] = useState("");
  const [lockedUntil, setLockedUntil] = useState(0);
  const now = useNow(1000);
  const shake = useAnimationControls();
  const locked = lockedUntil > now;

  const unlock = useMutation({
    mutationFn: () => api.unlock(token, password),
    onSuccess: onUnlocked,
    onError: (error) => {
      if (!isApiError(error)) return;
      if (error.status === 404 || error.code === "VAULT_GONE") return onGone();
      if (error.status === 429) setLockedUntil(Date.now() + (error.retryAfter ?? 60) * 1000);
      if (error.status === 401) {
        setPassword("");
        shake.start({ x: [0, -10, 10, -7, 7, -3, 0], transition: { duration: 0.42 } });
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
    <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.98 }} className="mx-auto flex max-w-md flex-col gap-6 py-4">
      <motion.span
        className="grid size-16 place-items-center rounded-2xl bg-fg text-bg"
        animate={unlock.isPending ? { rotate: [0, -6, 6, 0] } : { rotate: 0 }}
        transition={unlock.isPending ? { duration: 0.6, repeat: Infinity } : undefined}
      >
        <Lock size={26} />
      </motion.span>
      <div className="flex flex-col gap-2">
        <p className="eyebrow text-accent">Locked vault</p>
        <h1 className="text-3xl font-bold">Enter the password</h1>
        <p className="text-muted">{note ?? "The sender locked this vault. File names and sizes stay hidden until the password is right."}</p>
      </div>
      <motion.form animate={shake} onSubmit={submit} className="flex flex-col gap-3">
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
        <Button type="submit" disabled={!password || locked || unlock.isPending} className="py-3">
          {unlock.isPending ? "Checking…" : "Unlock"}
        </Button>
      </motion.form>
    </motion.section>
  );
}
