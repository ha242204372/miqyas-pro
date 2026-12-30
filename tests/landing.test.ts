import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NextRequest } from "next/server";
import { middleware } from "../src/middleware";
import {
  AUDIENCE_CARDS,
  COMPARISON_ROWS,
  HERO_SLIDES,
  QUICK_LINKS,
  WORKFLOW_STEPS,
} from "../src/lib/landing-content";
import { postLoginPath } from "../src/lib/post-login";

describe("Business landing content", () => {
  it("ships four hero slides, four audiences, and a six-row comparison", () => {
    assert.equal(HERO_SLIDES.length, 4);
    assert.equal(AUDIENCE_CARDS.length, 4);
    assert.equal(COMPARISON_ROWS.length, 6);
    assert.equal(WORKFLOW_STEPS.length, 3);
    assert.equal(QUICK_LINKS.some((item) => item.href === "/dashboard"), true);
    assert.equal(QUICK_LINKS.some((item) => item.href === "/ready-papers/ptb/9th-class/biology"), true);
    assert.match(HERO_SLIDES[0]?.title ?? "", /PTB, FBISE, and Cambridge/);
    assert.match(COMPARISON_ROWS[3]?.capability ?? "", /AI-Less/);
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
