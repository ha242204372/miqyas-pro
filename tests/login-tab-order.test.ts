import assert from "node:assert/strict";
import { describe, it } from "node:test";

describe("login tab order", () => {
  it("tabs from the logo through the language buttons before the form", async (t) => {
    const origin = process.env.MIQYAS_TEST_ORIGIN?.trim();
    if (!origin) {
      t.skip("Skipping login tab-order test: set MIQYAS_TEST_ORIGIN to the Miqyas app origin before running it.");
      return;
    }
    const { chromium } = await import("playwright");
    let browser;
    try {
      browser = await chromium.launch({
        headless: true,
        executablePath: process.env.MIQYAS_CHROME?.trim() || undefined,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.includes("Executable doesn't exist") || message.includes("browserType.launch")) {
        t.skip("Skipping login tab-order test: Playwright browser is not installed. Run npx playwright install chromium-headless-shell.");
        return;
      }
      throw error;
    }
    try {
      const page = await browser.newPage();
      await page.goto(`${origin}/login`, { waitUntil: "networkidle" });
      const seen: string[] = [];
      for (let i = 0; i < 14; i += 1) {
        await page.keyboard.press("Tab");
        seen.push(
          await page.evaluate(() => {
            const el = document.activeElement as HTMLElement | null;
            if (!el) return "";
            if (el.id === "mq-email") return "email";
            if (el.id === "mq-pw") return "password";
            const label = el.getAttribute("aria-label") || el.textContent || "";
            return label.replace(/\s+/g, " ").trim();
          }),
        );
      }
      assert.match(seen[0] ?? "", /Miqyas Pro/);
      assert.deepEqual(seen.slice(1), [
        "EN",
        "AR",
        "UR",
        "email",
        "password",
        "Show password",
        "✓Remember me",
        "Forgot password?",
        "Sign in",
        "ADAdmin",
        "SASub-admin",
        "TTeacher",
        "SStudent",
      ]);
    } finally {
      await browser?.close();
    }
  });
});
