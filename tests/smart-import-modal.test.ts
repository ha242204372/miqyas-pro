import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { lockPageScroll } from "../src/lib/scroll-lock";
import { rejectedFilesNotice } from "../src/lib/smart-import/ui-copy";

function style() {
  return { overflow: "", overscrollBehavior: "", paddingRight: "", paddingLeft: "" };
}

describe("smart import modal copy and scroll lock", () => {
  it("pluralises the upload rejection notice", () => {
    assert.equal(rejectedFilesNotice(1), "1 file was not added");
    assert.equal(rejectedFilesNotice(2), "2 files were not added");
    assert.equal(rejectedFilesNotice(0), "0 files were not added");
  });

  it("locks html and body scroll and restores the previous styles", () => {
    const html = { style: style(), clientWidth: 1265 };
    const body = { style: style() };
    body.style.overflow = "auto";
    const unlock = lockPageScroll({
      documentElement: html,
      body,
      innerWidth: 1280,
      direction: "ltr",
    });
    assert.equal(html.style.overflow, "hidden");
    assert.equal(body.style.overflow, "hidden");
    assert.equal(body.style.paddingRight, "15px");
    assert.equal(body.style.paddingLeft, "");
    unlock();
    assert.equal(html.style.overflow, "");
    assert.equal(body.style.overflow, "auto");
    assert.equal(body.style.paddingRight, "");
  });

  it("pads the left side in RTL so the scrollbar gap does not shift the page", () => {
    const html = { style: style(), clientWidth: 360 };
    const body = { style: style() };
    const unlock = lockPageScroll({
      documentElement: html,
      body,
      innerWidth: 375,
      direction: "rtl",
    });
    assert.equal(body.style.paddingLeft, "15px");
    assert.equal(body.style.paddingRight, "");
    unlock();
    assert.equal(body.style.paddingLeft, "");
  });
});
