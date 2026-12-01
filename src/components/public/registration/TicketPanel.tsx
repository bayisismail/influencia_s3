"use client";
import Image from "next/image";
import { useEffect, useState, useTransition } from "react";
import { downloadMyCertificate, downloadMyTicket, getMyTicket, type Ticket } from "@/modules/ops/actions";

/** Shown only to a confirmed participant who has proven reference + contact. */
export function TicketPanel({ reference, contact }: { reference: string; contact: string }) {
  const [t, setT] = useState<Ticket | null | undefined>(undefined);
  const [busy, start] = useTransition(); const [err, setErr] = useState(false);
  const [ticketErr, setTicketErr] = useState(false);
  useEffect(() => { let live = true; void getMyTicket(reference, contact).then((r) => { if (live) setT(r); }); return () => { live = false; }; }, [reference, contact]);
  if (!t) return t === undefined ? <p className="mt-6 text-sm text-charcoal/70">Loading your ticket…</p> : null;
  return (
    <section className="mt-6 rounded-2xl border border-emerald-300 bg-emerald-50 p-6">
      <h3 className="font-serif text-2xl">Your check-in ticket</h3>
      <p className="mt-1 text-sm text-charcoal/75">Thank you for registering. Your seat is approved and your payment is verified or covered by your scholarship.</p>
      <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
        <div><dt className="text-charcoal/60">Event</dt><dd className="font-medium">{t.eventTitle}</dd></div>
        <div><dt className="text-charcoal/60">Date</dt><dd>{t.eventDate}</dd></div>
        <div><dt className="text-charcoal/60">Venue</dt><dd>{t.venue}</dd></div>
        <div><dt className="text-charcoal/60">Reference</dt><dd>{reference}</dd></div>
      </dl>
      <p className="mt-4 text-sm text-charcoal/75">Show this personal QR code at the registration desk. Please don’t share it.</p>
      {t.qr && <Image unoptimized src={t.qr} alt={`Check-in QR code for ${reference}`} width={220} height={220} className="mt-4 rounded-xl bg-white p-2" />}
      <div className="mt-5">
        <button type="button" disabled={busy} className="rounded-full bg-crimson px-6 py-3 text-sm font-semibold uppercase tracking-[0.12em] text-white hover:bg-maroon disabled:opacity-60" onClick={() => start(async () => {
          setTicketErr(false); const f = await downloadMyTicket(reference, contact);
          if (!f) { setTicketErr(true); return; }
          const blob = new Blob([Uint8Array.from(atob(f.base64), (c) => c.charCodeAt(0))], { type: "application/pdf" });
          const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = f.filename; a.click(); URL.revokeObjectURL(a.href);
        })}>{busy ? "Preparing…" : "Download e-ticket (PDF)"}</button>
        {ticketErr && <p role="alert" className="mt-2 text-sm text-red-700">E-ticket unavailable right now.</p>}
      </div>
      {t.certificate && (
        <div className="mt-5"><button type="button" disabled={busy} className="rounded-full bg-crimson px-6 py-3 text-sm font-semibold uppercase tracking-[0.12em] text-white hover:bg-maroon disabled:opacity-60" onClick={() => start(async () => {
          setErr(false); const f = await downloadMyCertificate(reference, contact);
          if (!f) { setErr(true); return; }
          const blob = new Blob([Uint8Array.from(atob(f.base64), (c) => c.charCodeAt(0))], { type: "application/pdf" });
          const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = f.filename; a.click(); URL.revokeObjectURL(a.href);
        })}>{busy ? "Preparing…" : "Download certificate (PDF)"}</button>{err && <p role="alert" className="mt-2 text-sm text-red-700">Certificate unavailable right now.</p>}</div>)}
    </section>
  );
}
