"use client";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

export function SiteHeaderClient({ nav, logo, logoAlt }: { nav: { href: string; label: string }[]; logo?: string | null; logoAlt?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="absolute inset-x-0 top-0 z-50">
      <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center px-5 py-5 xl:grid-cols-2 xl:gap-8">
        <Link href="/" className="col-start-2 justify-self-center font-display text-2xl uppercase tracking-wide text-white xl:col-start-1" onClick={() => setOpen(false)} aria-label="Influencia home">
          {logo ? <Image src={logo} alt={logoAlt ?? "Influencia"} width={200} height={48} priority className="h-10 w-auto max-w-[11rem] object-contain" /> : "Influencia"}
        </Link>
        <nav aria-label="Primary" className="col-start-2 hidden items-center justify-self-end gap-2 text-xs text-white/90 xl:flex xl:gap-2 xl:text-sm">
          {nav.map((n) => <Link key={n.href} href={n.href} className="whitespace-nowrap transition hover:text-white hover:underline hover:underline-offset-8">{n.label}</Link>)}
          <Link href="/register" className="whitespace-nowrap rounded-full bg-white px-4 py-2 font-semibold text-crimson transition hover:bg-warm xl:px-5">Reserve Your Seat</Link>
        </nav>
        <button type="button" aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? "Close menu" : "Open menu"}
          className="col-start-3 flex h-11 w-11 justify-self-end flex-col items-center justify-center gap-1.5 xl:hidden" onClick={() => setOpen((v) => !v)}>
          <span className={`h-0.5 w-6 bg-white transition ${open ? "translate-y-2 rotate-45" : ""}`} />
          <span className={`h-0.5 w-6 bg-white transition ${open ? "opacity-0" : ""}`} />
          <span className={`h-0.5 w-6 bg-white transition ${open ? "-translate-y-2 -rotate-45" : ""}`} />
        </button>
      </div>
      <AnimatePresence>
        {open && (
          <motion.nav id="mobile-nav" aria-label="Mobile" initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.25 }} className="mx-4 rounded-2xl bg-maroon-deep/95 p-6 backdrop-blur xl:hidden">
            <ul className="flex flex-col gap-4 text-lg text-white">
              {nav.map((n) => <li key={n.href}><Link href={n.href} onClick={() => setOpen(false)}>{n.label}</Link></li>)}
              <li><Link href="/register" onClick={() => setOpen(false)} className="mt-2 inline-block rounded-full bg-white px-6 py-3 font-semibold text-crimson">Reserve Your Seat</Link></li>
            </ul>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
