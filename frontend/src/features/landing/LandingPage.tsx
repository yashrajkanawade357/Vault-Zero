import { ArrowRight, Clock, Download, Flame, KeyRound, Link2, Lock, ShieldCheck, Trash2, UploadCloud } from "lucide-react";
import { motion, type Variants } from "motion/react";
import { useRef, type ReactNode } from "react";
import { ButtonLink } from "../../components/Button";
import { dialog } from "../../components/nb";
import { useNow } from "../../lib/useNow";
import { FileTile } from "../upload/FileList";
import { CountdownRing } from "../vault/CountdownRing";

const wrap = "mx-auto w-full max-w-6xl px-4 sm:px-6";

// Sections settle into place as they scroll in, but always start visible.
const rise: Variants = { rest: { y: 18 }, in: { y: 0, transition: { type: "spring", stiffness: 260, damping: 26 } } };
const inView = { initial: "rest", whileInView: "in", viewport: { once: true, amount: 0.25 } } as const;

export function LandingPage() {
  return (
    <>
      <Hero />
      <HowItWorks />
      <Rules />
      <NeverKept />
      <FinalCta />
    </>
  );
}

function Hero() {
  return (
    <section className="overflow-hidden border-b-2 border-black bg-yellow-200">
      <div className={`${wrap} grid items-center gap-14 py-14 sm:py-20 lg:grid-cols-[1.1fr_0.9fr]`}>
        <motion.div
          className="flex flex-col items-start gap-6"
          initial="rest"
          animate="in"
          variants={{ in: { transition: { staggerChildren: 0.08 } } }}
        >
          <motion.span variants={rise} className="eyebrow -rotate-2 rounded-md border-2 border-black bg-orange-300 px-2.5 py-1 font-bold shadow-[2px_2px_0px_#000]">
            Zero-trust file drop
          </motion.span>
          <motion.h1 variants={rise} className="font-display text-6xl font-black uppercase leading-[0.9] tracking-tight sm:text-8xl">
            Share it.
            <span className="mt-3 block w-fit rounded-md border-2 border-black bg-white px-3 pb-1 pt-2 shadow-[5px_5px_0px_#000]">Then burn it.</span>
          </motion.h1>
          <motion.p variants={rise} className="max-w-[52ch] text-lg font-medium">
            Vault-Zero sends sensitive files through a link that self-destructs. You choose how long it lives and how many times it opens. When either runs out, the files are deleted.
          </motion.p>
          <motion.div variants={rise} className="flex flex-wrap items-center gap-4">
            <ButtonLink to="/send" color="orange" size="lg">
              Send a file <ArrowRight size={18} strokeWidth={2.5} />
            </ButtonLink>
            <ButtonLink to="#how-it-works" color="white" size="lg" onClick={(e) => { e.preventDefault(); document.getElementById("how-it-works")?.scrollIntoView({ behavior: "smooth" }); }}>
              How it works
            </ButtonLink>
          </motion.div>
          <motion.p variants={rise} className="font-mono text-sm font-medium">No account · Up to 100 MB · Gone in as little as 10 minutes</motion.p>
        </motion.div>
        <HeroVault />
      </div>
    </section>
  );
}

/** A decorative receiver card with a live demo countdown. */
function HeroVault() {
  const start = useRef(Date.now());
  const now = useNow(1000);
  const cycle = 3 * 60_000;
  const remaining = cycle - ((now - start.current) % cycle);

  return (
    <div className="relative mx-auto w-full max-w-md py-6" aria-hidden="true">
      <motion.div
        initial={{ rotate: 6, y: 30, opacity: 0 }}
        animate={{ rotate: 2, y: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 140, damping: 16, delay: 0.2 }}
        className={`${dialog} flex flex-col gap-5 p-5 sm:p-6`}
      >
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-2">
            <span className="eyebrow w-fit rounded-md border-2 border-black bg-lime-300 px-2 py-0.5 font-bold">Vault open</span>
            <p className="font-display text-3xl font-black uppercase leading-none">2 files for you</p>
          </div>
          <div className="origin-right scale-[0.8]">
            <CountdownRing remainingMs={remaining} />
          </div>
        </div>
        <ul className="flex flex-col divide-y-2 divide-black overflow-hidden rounded-md border-2 border-black">
          <li className="flex items-center gap-3 bg-white px-3 py-2.5">
            <FileTile name="q3-contract.pdf" type="application/pdf" />
            <span className="flex-1 truncate text-sm font-bold">q3-contract.pdf</span>
            <span className="font-mono text-xs font-medium">9.1 MB</span>
          </li>
          <li className="flex items-center gap-3 bg-white px-3 py-2.5">
            <FileTile name="site-photos.zip" type="application/zip" />
            <span className="flex-1 truncate text-sm font-bold">site-photos.zip</span>
            <span className="font-mono text-xs font-medium">42 MB</span>
          </li>
        </ul>
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex h-11 items-center gap-2 rounded-md border-2 border-black bg-lime-200 px-4 text-sm font-bold">
            <Download size={16} strokeWidth={2.5} /> Download all
          </span>
          <span className="font-mono text-xs font-medium">1 download left</span>
        </div>
      </motion.div>

      <Sticker className="-left-3 -top-1 bg-pink-200 sm:-left-8" rotate={-8} delay={0.6}>
        <Lock size={14} strokeWidth={2.5} /> Password locked
      </Sticker>
      <Sticker className="-bottom-2 right-2 bg-orange-300 sm:-right-6" rotate={6} delay={0.75}>
        <Flame size={14} strokeWidth={2.5} /> Burns at zero
      </Sticker>
    </div>
  );
}

function Sticker({ children, className, rotate, delay }: { children: ReactNode; className: string; rotate: number; delay: number }) {
  return (
    <motion.span
      initial={{ scale: 0, rotate: 0 }}
      animate={{ scale: 1, rotate, y: [0, -5, 0] }}
      transition={{
        scale: { type: "spring", stiffness: 300, damping: 14, delay },
        rotate: { type: "spring", stiffness: 300, damping: 14, delay },
        y: { duration: 3, repeat: Infinity, ease: "easeInOut", delay: delay + 0.6 },
      }}
      className={`eyebrow absolute z-10 flex items-center gap-1.5 rounded-md border-2 border-black px-3 py-1.5 font-bold shadow-[3px_3px_0px_#000] ${className}`}
    >
      {children}
    </motion.span>
  );
}

const steps = [
  { icon: UploadCloud, tone: "bg-cyan-200", title: "Drop your files", body: "Up to 10 files, 50 MB each and 100 MB in total. They go straight from your browser to private storage." },
  { icon: Clock, tone: "bg-violet-200", title: "Light the fuse", body: "Pick 10 minutes, 1 hour or 24 hours, and 1, 3 or 10 downloads. Add a password if you want one." },
  { icon: Link2, tone: "bg-pink-200", title: "Send the link", body: "The receiver opens it, unlocks it and downloads. Then the link burns and the files are deleted." },
];

function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-16 border-b-2 border-black bg-lime-100">
      <div className={`${wrap} flex flex-col gap-10 py-16 sm:py-20`}>
        <SectionHead eyebrow="How it works" title="Three steps. Then nothing." />
        <ol className="grid gap-6 md:grid-cols-3">
          {steps.map((step, i) => (
            <motion.li
              key={step.title}
              {...inView}
              variants={rise}
              transition={{ delay: i * 0.08 }}
              whileHover={{ x: -3, y: -3, boxShadow: "9px 9px 0px #000" }}
              className="flex flex-col gap-4 rounded-md border-2 border-black bg-white p-6 shadow-[6px_6px_0px_#000]"
            >
              <div className="flex items-center justify-between">
                <span className={`grid size-12 place-items-center rounded-md border-2 border-black ${step.tone}`}>
                  <step.icon size={22} strokeWidth={2.25} />
                </span>
                <span className="font-display text-6xl font-black leading-none text-black/15">{i + 1}</span>
              </div>
              <h3 className="font-display text-3xl font-black uppercase leading-none">{step.title}</h3>
              <p className="font-medium">{step.body}</p>
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const rules = [
  { label: "Time limit", values: ["10 min", "1 hour", "24 hours"], tone: "bg-violet-200", note: "The timer starts the moment the vault is sealed." },
  { label: "Download cap", values: ["1", "3", "10"], tone: "bg-cyan-200", note: "Pick 1 for a one-time view. The count can never go below zero." },
  { label: "Password", values: ["Optional"], tone: "bg-pink-200", note: "Nothing about the files shows until it's right. Five wrong tries locks it for a while." },
];

function Rules() {
  return (
    <section className="border-b-2 border-black bg-violet-100">
      <div className={`${wrap} grid gap-10 py-16 sm:py-20 lg:grid-cols-[0.8fr_1.2fr] lg:items-start`}>
        <SectionHead
          eyebrow="Your rules"
          title="Whichever runs out first wins."
          body="Every vault has a clock and a download counter. The first one to hit zero destroys the link, and the files are wiped from storage within minutes."
        />
        <div className="flex flex-col gap-5">
          {rules.map((rule) => (
            <motion.div {...inView} variants={rise} key={rule.label} className="flex flex-col gap-3 rounded-md border-2 border-black bg-white p-5 shadow-[4px_4px_0px_#000] sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-1 sm:max-w-[30ch]">
                <h3 className="font-display text-2xl font-black uppercase leading-none">{rule.label}</h3>
                <p className="text-sm font-medium">{rule.note}</p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {rule.values.map((v) => (
                  <span key={v} className={`rounded-md border-2 border-black px-3 py-1.5 font-mono text-sm font-bold ${rule.tone}`}>{v}</span>
                ))}
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

const promises = [
  { icon: KeyRound, title: "Passwords", body: "Stored only as argon2id hashes. We can't read yours, and neither can anyone who breaks in." },
  { icon: Link2, title: "Links", body: "Each link carries a 256-bit random token, so nobody can guess or count through them." },
  { icon: Download, title: "Downloads", body: "Every download uses a storage link that works for 60 seconds, then expires." },
  { icon: Trash2, title: "Files", body: "A cleanup job sweeps every 5 minutes and deletes anything expired or used up." },
];

function NeverKept() {
  return (
    <section className="border-b-2 border-black bg-pink-200">
      <div className={`${wrap} flex flex-col gap-10 py-16 sm:py-20`}>
        <SectionHead eyebrow="Zero trust" title="Built to forget." />
        <div className="grid gap-5 sm:grid-cols-2">
          {promises.map((p) => (
            <motion.div {...inView} variants={rise} key={p.title} className="flex gap-4 rounded-md border-2 border-black bg-white p-5 shadow-[4px_4px_0px_#000]">
              <span className="grid size-11 shrink-0 place-items-center rounded-md border-2 border-black bg-yellow-300">
                <p.icon size={20} strokeWidth={2.25} />
              </span>
              <div className="flex flex-col gap-1">
                <h3 className="font-display text-2xl font-black uppercase leading-none">{p.title}</h3>
                <p className="text-sm font-medium">{p.body}</p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

function FinalCta() {
  return (
    <section className="bg-orange-300">
      <div className={`${wrap} flex flex-col items-start gap-6 py-16 sm:flex-row sm:items-center sm:justify-between sm:py-20`}>
        <div className="flex items-center gap-4">
          <motion.span
            className="grid size-16 shrink-0 place-items-center rounded-md border-2 border-black bg-white shadow-[4px_4px_0px_#000]"
            animate={{ rotate: [0, -6, 6, 0] }}
            transition={{ duration: 2.4, repeat: Infinity, repeatDelay: 1.5 }}
          >
            <ShieldCheck size={30} strokeWidth={2.25} />
          </motion.span>
          <h2 className="font-display text-5xl font-black uppercase leading-[0.9] sm:text-6xl">Your file. Gone on schedule.</h2>
        </div>
        <ButtonLink to="/send" color="yellow" size="lg" className="shrink-0">
          Send a file <ArrowRight size={18} strokeWidth={2.5} />
        </ButtonLink>
      </div>
    </section>
  );
}

function SectionHead({ eyebrow, title, body }: { eyebrow: string; title: string; body?: string }) {
  return (
    <motion.div {...inView} variants={rise} className="flex flex-col items-start gap-3">
      <span className="eyebrow rounded-md border-2 border-black bg-white px-2 py-1 font-bold">{eyebrow}</span>
      <h2 className="font-display text-5xl font-black uppercase leading-[0.9] sm:text-6xl">{title}</h2>
      {body && <p className="max-w-[52ch] font-medium">{body}</p>}
    </motion.div>
  );
}
