import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NextRequest } from "next/server";
import { middleware } from "../src/middleware";
import {
  BENTO_CARDS,
  BOARD_TABS,
  COMPARISON_ROWS,
  HERO_SAMPLE_LINKS,
  HERO_SLIDES,
  HERO_URDU_LINE,
  LANDING_FAQS,
  LANDING_PRICING,
  WORKFLOW_STEPS,
} from "../src/lib/landing-content";
import { POSITIONING } from "../src/lib/marketing-pricing";
import { postLoginPath } from "../src/lib/post-login";

describe("Business landing content", () => {
  it("ships the positioning hero, four slides, board tabs, bento cards, and comparison rows", () => {
    assert.match(POSITIONING, /One Bank, Two Outputs/);
    assert.match(HERO_URDU_LINE, /ایک بینک/);
    assert.equal(HERO_SLIDES.length, 4);
    assert.equal(HERO_SLIDES.every((slide) => slide.rows.length === 3), true);
    assert.equal(HERO_SAMPLE_LINKS.length >= 3, true);
    assert.deepEqual(
      BOARD_TABS.map((tab) => tab.label),
      ["Pakistan Boards", "GCC Exams"],
    );
    assert.equal(JSON.stringify(BOARD_TABS).includes("EmSAT"), false);
    assert.equal(BENTO_CARDS.length, 4);
    assert.equal(COMPARISON_ROWS.length, 6);
    assert.equal(WORKFLOW_STEPS.length, 3);
    assert.deepEqual(
      WORKFLOW_STEPS.map((step) => step.tone),
      ["navy", "aqua", "coral"],
    );
    assert.match(COMPARISON_ROWS[3]?.capability ?? "", /AI-Less/);
  });

  it("previews Free Teachers, Academy Pro, and School Network with PKR and GCC prices", () => {
    assert.deepEqual(
      LANDING_PRICING.map((plan) => plan.name),
      ["Free Teachers", "Academy Pro", "School Network"],
    );
    assert.equal(LANDING_PRICING.every((plan) => plan.pkr.some((price) => price.includes("PKR"))), true);
    assert.equal(LANDING_PRICING.every((plan) => plan.gcc.some((price) => price.includes("SAR"))), true);
    assert.equal(LANDING_PRICING.every((plan) => plan.gcc.some((price) => price.includes("AED"))), true);
    assert.equal(LANDING_FAQS.length >= 4 && LANDING_FAQS.length <= 5, true);
    assert.equal(LANDING_FAQS.some((item) => /Ready Papers free/i.test(item.question)), true);
    assert.equal(LANDING_FAQS.some((item) => /Nastaleeq and OMR/i.test(item.question)), true);
    assert.equal(LANDING_FAQS.some((item) => /Sets A–D/.test(item.question)), true);
    assert.equal(LANDING_FAQS.some((item) => /self-host/i.test(item.question)), true);
  });
});

describe("Post-login routing", () => {
  it("sends academy users to the console dashboard by default", () => {
    assert.equal(postLoginPath(null), "/dashboard");
    assert.equal(postLoginPath("/"), "/dashboard");
    assert.equal(postLoginPath("/login"), "/dashboard");
    assert.equal(postLoginPath("/builder"), "/builder");
    assert.equal(postLoginPath("https://evil.example"), "/dashboard");
  });
});

describe("Public landing middleware", () => {
  it("keeps / public and protects /dashboard", () => {
    const home = middleware(new NextRequest("http://localhost:3000/"));
    assert.equal(home.status, 200);

    const dashboard = middleware(new NextRequest("http://localhost:3000/dashboard"));
    assert.equal(dashboard.status, 307);
    assert.equal(dashboard.headers.get("location")?.includes("/login"), true);
    assert.equal(dashboard.headers.get("location")?.includes("next=%2Fdashboard"), true);
  });
});
