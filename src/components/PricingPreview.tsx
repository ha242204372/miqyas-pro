"use client";

import { useState } from "react";
import { LANDING_PRICING } from "@/lib/landing-content";
import { PRICING_NOTE } from "@/lib/marketing-pricing";

export function PricingPreview() {
  const [currency, setCurrency] = useState<"pkr" | "gcc">("pkr");

  return (
    <section id="pricing" className="mx-auto w-full min-w-0 max-w-7xl overflow-x-hidden px-4 py-14 sm:px-6">
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--th-accent)]">Pricing preview</p>
      <h2 className="mt-2 max-w-3xl text-3xl font-bold tracking-tight text-[var(--th-text)]">
        Schools & Academies Pricing Preview
      </h2>
      <p className="mt-3 max-w-3xl text-sm leading-7 text-[var(--th-text-2)]">
        Transparent planning prices for free teacher access, academy seats, and school networks.
      </p>
      <p className="mt-2 text-sm text-[var(--th-text-2)]">{PRICING_NOTE}</p>
      <div className="mt-6 inline-flex rounded-full border border-[var(--th-border)] bg-[var(--th-surface)] p-1" role="tablist" aria-label="Pricing currency">
        <button
          type="button"
          role="tab"
          aria-selected={currency === "pkr"}
          className={`min-h-11 rounded-full px-4 py-2 text-sm font-semibold ${currency === "pkr" ? "bg-[var(--th-accent)] text-white" : "text-[var(--th-text-2)]"}`}
          onClick={() => setCurrency("pkr")}
        >
          PKR
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={currency === "gcc"}
          className={`min-h-11 rounded-full px-4 py-2 text-sm font-semibold ${currency === "gcc" ? "bg-[var(--th-accent)] text-white" : "text-[var(--th-text-2)]"}`}
          onClick={() => setCurrency("gcc")}
        >
          SAR/AED
        </button>
      </div>
      <div className="mt-8 grid min-w-0 gap-4 lg:grid-cols-3">
        {LANDING_PRICING.map((plan, index) => (
          <article
            key={plan.name}
            className={`glass-panel flex h-full min-w-0 flex-col p-5 ${index === 1 ? "ring-2 ring-[var(--th-highlight)]" : ""}`}
          >
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--th-accent-2)]">{plan.name}</p>
            <ul className="mt-3 space-y-1">
              {(currency === "pkr" ? plan.pkr : plan.gcc).map((price) => (
                <li key={price} className="text-lg font-bold text-[var(--th-text)]">
                  {price}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm leading-6 text-[var(--th-text-2)]">{plan.audience}</p>
            <ul className="mt-4 space-y-1.5 text-sm text-[var(--th-text)]">
              {plan.features.map((feature) => (
                <li key={feature}>{feature}</li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </section>
  );
}
