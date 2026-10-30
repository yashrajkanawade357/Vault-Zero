import { useEffect, type ReactNode } from "react";
import { Link, Route, Routes, useLocation } from "react-router";
import { ButtonLink } from "./components/Button";
import { LandingPage } from "./features/landing/LandingPage";
import { Gone } from "./features/vault/Gone";
import { VaultPage } from "./features/vault/VaultPage";
import { UploadPage } from "./features/upload/UploadPage";
import { USE_MOCKS } from "./lib/api";

// Sender pages sit on yellow, receiver pages on cyan, so each side has its own world.
const pageColor = (path: string) => (path.startsWith("/vault/") ? "#a6faff" : path === "/" || path === "/send" ? "#fff59f" : "#ffa6f6");

export function App() {
  const { pathname } = useLocation();
  const landing = pathname === "/";
  // The landing page runs wide; app pages keep a narrow column that the header lines up with.
  const width = landing ? "max-w-6xl" : "max-w-3xl";

  useEffect(() => {
    document.body.style.background = pageColor(pathname);
  }, [pathname]);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b-2 border-black bg-white">
        <div className={`mx-auto flex w-full ${width} items-center justify-between gap-4 px-4 py-3 sm:px-6`}>
          <Link to="/" className="flex items-center gap-2.5 rounded-md">
            <Mark />
            <span className="font-display text-2xl font-black uppercase tracking-tight">Vault-Zero</span>
          </Link>
          <div className="flex items-center gap-3">
            {USE_MOCKS && !landing && (
              <span className="eyebrow rounded-full border-2 border-black bg-lime-200 px-3 py-1 font-bold" title="VITE_USE_MOCKS=true: no backend is called">
                Mock API
              </span>
            )}
            {landing && (
              <>
                <a href="#how-it-works" className="hidden rounded-md px-2 py-1 text-sm font-bold hover:underline hover:decoration-2 hover:underline-offset-4 sm:block">
                  How it works
                </a>
                <ButtonLink to="/send" color="orange" size="sm">Send files</ButtonLink>
              </>
            )}
          </div>
        </div>
      </header>
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/send" element={<Column><UploadPage /></Column>} />
          <Route path="/vault/:token" element={<Column><VaultPage /></Column>} />
          <Route path="*" element={<Column><Gone /></Column>} />
        </Routes>
      </main>
      <footer className="border-t-2 border-black bg-white">
        <p className={`mx-auto w-full ${width} px-4 py-4 text-xs font-medium sm:px-6`}>
          Files are deleted when the timer runs out or the last download is used. Nothing is kept after that.
        </p>
      </footer>
    </div>
  );
}

function Column({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">{children}</div>;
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
