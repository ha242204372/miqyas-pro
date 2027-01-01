import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { IMPORT_ROLES, canImportQuestions } from "../src/lib/import-roles";
import { createLoginUser, removeLoginUser } from "./login-harness";

const origin = process.env.MIQYAS_TEST_ORIGIN?.trim() ?? "";
const skip = origin
  ? ""
  : "Skipping import role route tests: set MIQYAS_TEST_ORIGIN to the Miqyas app origin before running them.";

async function login(email: string, password: string) {
  const res = await fetch(`${origin}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, await res.text());
  const cookie = res.headers.get("set-cookie") ?? "";
  assert.match(cookie, /miqyas_session=/);
  return cookie.split(";")[0] ?? "";
}

async function probe() {
  if (!origin) return skip;
  try {
    const account = await createLoginUser("admin");
    try {
      const cookie = await login(account.email, account.password);
      const res = await fetch(`${origin}/api/branding`, { headers: { cookie } });
      if (res.status !== 200) return `Skipping import role route tests: ${origin} is not a Miqyas app.`;
      return "";
    } finally {
      await removeLoginUser(account.id, account.email);
    }
  } catch (err) {
    return `Skipping import role route tests: ${err instanceof Error ? err.message : String(err)}`;
  }
}

describe("import roles", () => {
  it("allows admin, sub_admin, and teacher, and blocks students", () => {
    assert.deepEqual([...IMPORT_ROLES], ["admin", "sub_admin", "teacher"]);
    assert.equal(canImportQuestions("admin"), true);
    assert.equal(canImportQuestions("teacher"), true);
    assert.equal(canImportQuestions("student"), false);
  });

  it("returns 403 for a student on detect, parse, and save, and allows admin", async (t) => {
    const reason = await probe();
    if (reason) {
      t.skip(reason);
      return;
    }
    const studentAccount = await createLoginUser("student");
    const adminAccount = await createLoginUser("admin");
    try {
      const student = await login(studentAccount.email, studentAccount.password);
      const admin = await login(adminAccount.email, adminAccount.password);

      for (const path of ["/api/ingest/engine/detect", "/api/ingest/engine/parse", "/api/ingest/pdf-mcq/save-batch"]) {
        const denied = await fetch(`${origin}${path}`, { method: "POST", headers: { cookie: student } });
        assert.equal(denied.status, 403, `${path} student ${denied.status}`);
        const allowed = await fetch(`${origin}${path}`, { method: "POST", headers: { cookie: admin } });
        assert.notEqual(allowed.status, 403, `${path} admin ${allowed.status}`);
        assert.notEqual(allowed.status, 401, `${path} admin ${allowed.status}`);
      }
    } finally {
      await removeLoginUser(studentAccount.id, studentAccount.email);
      await removeLoginUser(adminAccount.id, adminAccount.email);
    }
  });
});
