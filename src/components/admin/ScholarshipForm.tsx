"use client";

import { useState } from "react";
import { btnGhost, field } from "@/components/admin/ui";
import { saveRegistrationScholarship } from "@/modules/admin/actions";
import { formatMoney } from "@/modules/payments/fees";

interface FeeOption {
  code: string;
  label: string;
  amount: number;
  currency: string;
}

export function ScholarshipForm({
  registrationId,
  scholarshipAmount,
  feeOptions,
  locked,
}: {
  registrationId: string;
  scholarshipAmount: number;
  feeOptions: FeeOption[];
  locked: boolean;
}) {
  const [awarded, setAwarded] = useState(scholarshipAmount > 0);
  const [amountInput, setAmountInput] = useState(scholarshipAmount > 0 ? String(scholarshipAmount) : "");
  const parsedAmount = Number(amountInput);
  const scholarship = awarded && Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : 0;

  return (
    <form action={saveRegistrationScholarship} className="mt-6 space-y-3 border-t border-charcoal/10 pt-4">
      <input type="hidden" name="id" value={registrationId} />
      <h3 className="font-medium">Scholarship adjustment</h3>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="scholarship" checked={awarded} disabled={locked} onChange={(event) => setAwarded(event.target.checked)} />
        Award scholarship
      </label>
      <label className="block text-sm">Scholarship amount (INR)
        <input
          name="scholarshipAmount"
          type="number"
          min="0.01"
          max="10000000"
          step="0.01"
          inputMode="decimal"
          value={amountInput}
          disabled={locked || !awarded}
          onChange={(event) => setAmountInput(event.target.value)}
          placeholder="0.00"
          className={`${field} mt-1`}
        />
      </label>
      <div aria-live="polite" className="rounded-xl bg-warm p-3 text-sm">
        {feeOptions.length ? feeOptions.map((option) => {
          const applied = Math.min(option.amount, scholarship);
          const balance = Math.max(0, Math.round((option.amount - applied) * 100) / 100);
          return (
            <p key={option.code}>
              {option.label}: {formatMoney(option.amount, option.currency)} - {formatMoney(applied, option.currency)} scholarship = <strong>{formatMoney(balance, option.currency)} balance</strong>
            </p>
          );
        }) : <p>No active payment options are configured, so the balance cannot be calculated.</p>}
      </div>
      <p className="text-xs text-charcoal/60">
        {locked ? "Payment has started; the scholarship amount can no longer be changed." : "Saving approves this participant to pay. Their payment page then shows the balance and payment options."}
      </p>
      <button className={`${btnGhost} disabled:opacity-50`} disabled={locked}>Save scholarship &amp; open payment</button>
    </form>
  );
}
