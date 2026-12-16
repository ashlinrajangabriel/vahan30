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
