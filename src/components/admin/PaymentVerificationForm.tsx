"use client";

import { useState } from "react";
import { btn, field } from "@/components/admin/ui";
import { verifyPayment } from "@/modules/admin/actions";
import { formatMoney } from "@/modules/payments/fees";

export function PaymentVerificationForm({
  paymentId,
  back,
  baseAmount,
  paymentAmount,
  scholarshipAmount,
  currency,
  alreadyVerified = false,
}: {
  paymentId: string;
  back: string;
  baseAmount: number;
  paymentAmount: number;
  scholarshipAmount: number;
  currency: string;
  alreadyVerified?: boolean;
}) {
  const [awarded, setAwarded] = useState(scholarshipAmount > 0);
  const [amountInput, setAmountInput] = useState(scholarshipAmount > 0 ? String(scholarshipAmount) : "");
  const parsedAmount = Number(amountInput);
  const requestedScholarship = awarded && Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : 0;
  const appliedScholarship = Math.min(baseAmount, requestedScholarship);
  const netDue = Math.max(0, Math.round((baseAmount - appliedScholarship) * 100) / 100);
  const creditDue = Math.max(0, Math.round((paymentAmount - netDue) * 100) / 100);

  return (
    <form action={verifyPayment} className="space-y-3 rounded-xl bg-warm p-4">
      <input type="hidden" name="paymentId" value={paymentId} />
      <input type="hidden" name="back" value={back} />
      <h3 className="font-medium">{alreadyVerified ? "Scholarship adjustment" : "Verify payment and scholarship"}</h3>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="scholarship" checked={awarded} onChange={(event) => setAwarded(event.target.checked)} />
        Award scholarship
      </label>
      <label className="block text-sm">Scholarship amount ({currency})
        <input
          name="scholarshipAmount"
          type="number"
          min="0.01"
          max="10000000"
          step="0.01"
          inputMode="decimal"
          value={amountInput}
          disabled={!awarded}
          onChange={(event) => setAmountInput(event.target.value)}
          placeholder="0.00"
          className={`${field} mt-1`}
        />
      </label>
      <div aria-live="polite" className="space-y-1 text-sm">
        <p>Original total: {formatMoney(baseAmount, currency)}</p>
        <p>Scholarship applied: {formatMoney(appliedScholarship, currency)}</p>
        <p>Balance after scholarship: <strong>{formatMoney(netDue, currency)}</strong></p>
        <p>Payment received: {formatMoney(paymentAmount, currency)}</p>
        {creditDue > 0 && <p className="font-semibold text-crimson">Credit / refund due: {formatMoney(creditDue, currency)}</p>}
      </div>
      <p className="text-xs text-charcoal/60">Any credit shown is recorded as due; it is not marked as refunded until a refund is actually processed.</p>
      <button className={`${btn} disabled:opacity-50`} disabled={awarded && (!Number.isFinite(parsedAmount) || parsedAmount <= 0)}>
        {alreadyVerified ? "Save scholarship adjustment" : "Save scholarship & verify payment"}
      </button>
    </form>
  );
}
