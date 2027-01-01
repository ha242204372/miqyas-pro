import Link from "next/link";
import { StatusTrack } from "@/components/account/StatusTrack";
import { getSessionUser } from "@/lib/auth";
import { loadPilotPricing, PLACEHOLDER_TAG } from "@/lib/pilot-pricing";
import "@/app/gap-screens.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Pilot pricing — Miqyas Pro",
  description: "Fixed pilot prices, trial terms, and account status for Miqyas Pro academies.",
};

function Price({ value, period }: { value: string | null; period: string }) {
  if (!value) {
    return (
      <div>
        <div className="price">Rs —/{period}</div>
        <span className="ph">{PLACEHOLDER_TAG}</span>
      </div>
    );
  }
  return <div className="price">{value}/{period}</div>;
}

export default async function PricingPage() {
  const pricing = loadPilotPricing();
  const user = await getSessionUser();
  const startHref = user ? "/upgrade" : "/signup";
  return (
    <main className="gap mx-auto w-full max-w-7xl px-4 py-10 sm:px-6">
      <div className="stack" style={{ textAlign: "center", alignItems: "center" }}>
        <span className="kicker">Pilot pricing</span>
        <h1 className="h1">One fixed price. Active the moment your payment is confirmed.</h1>
        <p className="sub" style={{ maxWidth: 640 }}>
          Your account always shows whether you are on trial, waiting for payment, or active.
        </p>
      </div>
      <div className="grid3" style={{ marginTop: 28 }}>
        {pricing.plans.map((plan) => (
          <article key={plan.id} className={"plan" + (plan.recommended ? " reco" : "")}>
            {plan.recommended ? <span className="ribbon">Recommended</span> : null}
            <div>
              <b style={{ fontSize: 17, color: "var(--navy)" }}>{plan.name}</b>
              <div className="sub">{plan.audience}</div>
            </div>
            <Price value={plan.price} period={plan.period} />
            <ul>{plan.features.map((feature) => <li key={feature}>{feature}</li>)}</ul>
            <Link href={startHref} className={"btn block " + (plan.recommended ? "primary" : "")}>Start pilot</Link>
          </article>
        ))}
      </div>
      <div className="terms" style={{ marginTop: 24 }}>
        <div className="term"><b>Trial</b>{pricing.trialDays === null ? <span className="ph">{PLACEHOLDER_TAG}</span> : <span>{pricing.trialDays} days</span>}</div>
        <div className="term"><b>Renewal</b>{pricing.renewal ? <span>{pricing.renewal}</span> : <span className="ph">{PLACEHOLDER_TAG}</span>}</div>
        <div className="term"><b>Refunds</b>{pricing.refund ? <span>{pricing.refund}</span> : <span className="ph">{PLACEHOLDER_TAG}</span>}</div>
      </div>
      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 24 }}>
        <h2 className="h2">How activation works</h2>
        <StatusTrack at={2} />
        <div className="vs">
          <div className="us"><b>Miqyas Pro</b><p className="sub">Active as soon as your payment is confirmed. No separate activation step.</p></div>
          <div><b>Common elsewhere</b><p className="sub">Accounts are switched on by hand: about 15 minutes to 2 hours after payment is confirmed.</p></div>
        </div>
      </div>
    </main>
  );
}
