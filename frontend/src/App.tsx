import { Link, Route, Routes } from "react-router";
import { Gone } from "./features/vault/Gone";
import { VaultPage } from "./features/vault/VaultPage";
import { UploadPage } from "./features/upload/UploadPage";
import { USE_MOCKS } from "./lib/api";

export function App() {
  return (
    <div className="min-h-dvh flex flex-col">
      <header className="mx-auto w-full max-w-3xl px-4 sm:px-6 pt-6 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 rounded-md">
          <Mark />
          <span className="font-display text-lg font-bold tracking-tight">Vault-Zero</span>
        </Link>
        {USE_MOCKS && (
          <span className="eyebrow rounded-full border border-line px-2.5 py-1 text-muted" title="VITE_USE_MOCKS=true: no backend is called">
            Mock API
          </span>
        )}
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 sm:px-6 py-10 sm:py-14">
        <Routes>
          <Route path="/" element={<UploadPage />} />
          <Route path="/vault/:token" element={<VaultPage />} />
          <Route path="*" element={<Gone />} />
        </Routes>
      </main>
      <footer className="mx-auto w-full max-w-3xl px-4 sm:px-6 pb-8 text-xs text-muted">
        Files are deleted when the timer runs out or the last download is used. Nothing is kept after that.
      </footer>
    </div>
  );
}

function Mark() {
  return (
    <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" className="fill-fg" />
      <circle cx="16" cy="16" r="9" fill="none" className="stroke-accent" strokeWidth="3" strokeDasharray="42 57" strokeLinecap="round" transform="rotate(-90 16 16)" />
      <circle cx="16" cy="16" r="2.5" className="fill-bg" />
    </svg>
  );
}
