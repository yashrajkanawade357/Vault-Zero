import { useEffect } from "react";
import { Link, Route, Routes, useLocation } from "react-router";
import { Gone } from "./features/vault/Gone";
import { VaultPage } from "./features/vault/VaultPage";
import { UploadPage } from "./features/upload/UploadPage";
import { USE_MOCKS } from "./lib/api";

// Sender pages sit on yellow, receiver pages on cyan, so each side has its own world.
const pageColor = (path: string) => (path.startsWith("/vault/") ? "#a6faff" : path === "/" ? "#fff59f" : "#ffa6f6");

export function App() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.body.style.background = pageColor(pathname);
  }, [pathname]);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b-2 border-black bg-white">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 rounded-md">
            <Mark />
            <span className="font-display text-2xl font-black uppercase tracking-tight">Vault-Zero</span>
          </Link>
          {USE_MOCKS && (
            <span className="eyebrow rounded-full border-2 border-black bg-lime-200 px-3 py-1 font-bold" title="VITE_USE_MOCKS=true: no backend is called">
              Mock API
            </span>
          )}
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
        <Routes>
          <Route path="/" element={<UploadPage />} />
          <Route path="/vault/:token" element={<VaultPage />} />
          <Route path="*" element={<Gone />} />
        </Routes>
      </main>
      <footer className="border-t-2 border-black bg-white">
        <p className="mx-auto w-full max-w-3xl px-4 py-4 text-xs font-medium sm:px-6">
          Files are deleted when the timer runs out or the last download is used. Nothing is kept after that.
        </p>
      </footer>
    </div>
  );
}

function Mark() {
  return (
    <svg width="34" height="34" viewBox="0 0 32 32" aria-hidden="true">
      <rect x="3" y="3" width="27" height="27" rx="4" fill="#000" />
      <rect x="1" y="1" width="27" height="27" rx="4" fill="#ff965b" stroke="#000" strokeWidth="2" />
      <circle cx="14.5" cy="14.5" r="7" fill="#fff59f" stroke="#000" strokeWidth="2" />
      <path d="M14.5 10.5v4l2.5 2" fill="none" stroke="#000" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
