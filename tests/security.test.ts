import assert from "node:assert/strict";
import { test } from "node:test";
import { TokenBucket } from "../src/lib/security/rate-limit.ts";
import { issueSession, readSession, SESSION_SECONDS } from "../src/lib/security/session.ts";

test("token bucket blocks a burst and refills", () => {
  const bucket = new TokenBucket(3, 3000);
  for (let i = 0; i < 3; i++) assert.equal(bucket.take("a", 0).ok, true);
  assert.equal(bucket.take("a", 0).ok, false);
  assert.equal(bucket.take("b", 0).ok, true);
  assert.equal(bucket.take("a", 1000).ok, true);
});

test("session rejects tampering and expiry", () => {
  const token = issueSession("clerk1", 0);
  assert.equal(readSession(token, 1), "clerk1");
  assert.equal(readSession(token.replace("clerk1", "admin1"), 1), null);
  assert.equal(readSession(`${token}.x`, 1), null);
  assert.equal(readSession(token, SESSION_SECONDS * 1000 + 1), null);
});

test("profile input is validated and sign-out-everywhere revokes older sessions", async () => {
  const { db, saveProfile, signOutEverywhere } = await import("../src/lib/data/store.ts");
  const { issueSession, issuedAt } = await import("../src/lib/security/session.ts");
  const me = db().users.find((u) => u.id === "citizen1")!;
  const base = { mobile: "+91 98765 43210", email: "", address: "1 Test Street, Chennai", sms: true, email_alerts: false };
  saveProfile(me, base);
  assert.equal(me.profile!.mobile, "9876543210");
  assert.throws(() => saveProfile(me, { ...base, mobile: "12345" }), /mobile/);
  assert.throws(() => saveProfile(me, { ...base, email_alerts: true }), /email/);
  assert.throws(() => saveProfile(db().users.find((u) => u.id === "clerk1")!, base), /applicants/);
  const old = issueSession("citizen1", 1_000);
  signOutEverywhere(me, 2_000);
  assert.ok(issuedAt(old)! <= me.profile!.sessionsValidAfter);
});
