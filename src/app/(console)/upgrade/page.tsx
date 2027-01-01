"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { StatusTrack } from "@/components/account/StatusTrack";
import { PLACEHOLDER_TAG, type PilotPlan } from "@/lib/pilot-pricing";
import "@/app/gap-screens.css";

type Pricing = {
  plans: PilotPlan[];
  paymentDetails: string | null;
};

export default function UpgradePage() {
  const [role, setRole] = useState<string | null>(null);
  const [pricing, setPricing] = useState<Pricing | null>(null);
  const [planId, setPlanId] = useState("academy_pilot");
  const [reference, setReference] = useState("");
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState("trial");

  useEffect(() => {
    fetch("/api/auth/me").then((res) => res.json()).then((data) => setRole(data.user?.role ?? null));
    fetch("/api/pricing").then((res) => res.json()).then(setPricing);
    fetch("/api/billing/status").then((res) => res.json()).then((data) => setStatus(data.account?.status ?? "trial"));
  }, []);

  async function submit() {
    const res = await fetch("/api/billing/upgrade", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ planId, paymentReference: reference, amount }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error ?? "Could not send payment details.");
      return;
    }
    setStatus(data.account.status);
    setMessage("Payment details sent. Status is Payment pending.");
  }

  if (role === "student") {
    return (
      <div className="gap">
        <div className="notice warn"><div><b>Billing is managed by your academy</b><p>Students never see pricing or payment screens.</p></div></div>
      </div>
    );
  }
  if (role === "teacher") {
    return (
      <div className="gap">
        <div className="notice warn"><div><b>Only the academy admin can upgrade</b><p>You can see the trial status. Ask your academy admin to upgrade.</p></div></div>
      </div>
    );
  }

  return (
    <div className="gap grid2">
      <div className="card stack">
        <h1 className="h2">Upgrade · step 1 of 2 · Choose a plan</h1>
        <div className="grid3">
          {(pricing?.plans ?? []).map((plan) => (
            <button key={plan.id} type="button" className={"cls" + (planId === plan.id ? " on" : "")} onClick={() => setPlanId(plan.id)}>
              <b>{plan.name}</b>
              <span className="price" style={{ fontSize: 22 }}>{plan.price ? `${plan.price}/${plan.period}` : `Rs —/${plan.period}`}</span>
              {!plan.price ? <span className="ph">{PLACEHOLDER_TAG}</span> : null}
              {planId === plan.id ? <span className="chip active">Selected</span> : null}
            </button>
          ))}
        </div>
        <h2 className="h2">Step 2 · Pay and tell us</h2>
        <p className="sub">
          Pilot payments are checked by the Miqyas team. Online payment comes later.
          Payment details: {pricing?.paymentDetails ? pricing.paymentDetails : <span className="ph">{PLACEHOLDER_TAG}</span>}.
        </p>
        <div className="grid2">
          <div className="field"><label htmlFor="pay-ref">Payment reference or transaction ID</label><input id="pay-ref" className="inp" placeholder="e.g. TID 000000" value={reference} onChange={(event) => setReference(event.target.value)} /></div>
          <div className="field"><label htmlFor="pay-amount">Amount paid</label><input id="pay-amount" className="inp" placeholder="Rs —" value={amount} onChange={(event) => setAmount(event.target.value)} /></div>
        </div>
        <div className="racts">
          <button type="button" className="btn primary" onClick={submit} disabled={status === "active"}>I have paid · send for confirmation</button>
          <Link className="btn" href="/pricing">See public pricing</Link>
        </div>
        {message ? <p className="sub">{message}</p> : null}
      </div>
      <div className="card stack">
        <h2 className="h2">What happens next</h2>
        <StatusTrack at={status === "payment_pending" ? 1 : status === "active" ? 2 : 0} />
        <p className="sub">After you send this, your status changes to <b>Payment pending</b>. As soon as the payment is confirmed, it changes to <b>Active</b>.</p>
        <div className="notice info"><div><b>Nothing is locked while you wait</b><p>Papers you already made and your imported bank stay open.</p></div></div>
      </div>
    </div>
  );
}
