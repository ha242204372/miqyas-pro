import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("report dialog accessibility", () => {
  it("reuses the Smart Import focus trap, Escape close, and scroll lock", () => {
    const source = readFileSync(new URL("../src/components/reports/ReportQuestion.tsx", import.meta.url), "utf8");
    assert.match(source, /lockPageScroll/);
    assert.match(source, /event\.key === "Escape"/);
    assert.match(source, /event\.key !== "Tab"/);
    assert.match(source, /\.focus\(\)/);
    assert.match(source, /aria-modal="true"/);
  });

  it("moves focus into the dialog, traps Tab, closes on Esc, and restores the trigger", async (t) => {
    const origin = process.env.MIQYAS_TEST_ORIGIN?.trim();
    if (!origin) {
      t.skip("Skipping report dialog test: set MIQYAS_TEST_ORIGIN to the Miqyas app origin before running it.");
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
        t.skip("Skipping report dialog test: Playwright browser is not installed.");
        return;
      }
      throw error;
    }
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      await page.goto(`${origin}/login`, { waitUntil: "networkidle" });
      await page.getByRole("button", { name: "AD Admin" }).click();
      await page.waitForURL(/dashboard/, { timeout: 20000 });
      await page.goto(`${origin}/questions`, { waitUntil: "networkidle" });
      const trigger = page.getByRole("button", { name: "Report this question" }).first();
      await trigger.waitFor({ timeout: 20000 });
      await trigger.click();
      const dialog = page.getByRole("dialog", { name: "Report this question" });
      await dialog.waitFor({ timeout: 10000 });
      const focusedInDialog = await page.evaluate(() => {
        const dialogEl = document.querySelector('[role="dialog"]');
        return Boolean(dialogEl && dialogEl.contains(document.activeElement));
      });
      assert.equal(focusedInDialog, true);
      const locked = await page.evaluate(() => ({
        html: document.documentElement.style.overflow,
        body: document.body.style.overflow,
      }));
      assert.equal(locked.html, "hidden");
      assert.equal(locked.body, "hidden");

      await page.keyboard.press("Shift+Tab");
      const stillTrapped = await page.evaluate(() => {
        const dialogEl = document.querySelector('[role="dialog"]');
        return Boolean(dialogEl && dialogEl.contains(document.activeElement));
      });
      assert.equal(stillTrapped, true);

      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden", timeout: 5000 });
      const restored = await page.evaluate(() => (document.activeElement as HTMLElement | null)?.textContent?.trim());
      assert.equal(restored, "Report this question");
      const unlocked = await page.evaluate(() => ({
        html: document.documentElement.style.overflow,
        body: document.body.style.overflow,
      }));
      assert.notEqual(unlocked.html, "hidden");
      assert.notEqual(unlocked.body, "hidden");
    } finally {
      await browser?.close();
    }
  });
});
