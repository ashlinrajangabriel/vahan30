import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { after, before, test } from "node:test";

/** A minimal stand-in for the Redis REST interface: GET, SET (NX, EX), EXISTS, EXPIRE over /pipeline. */
const data = new Map<string, string>();
let calls = 0;
let server: Server;
function run(cmd: string[]): unknown {
  const [op, key, value, ...opts] = cmd.map(String);
  switch (op!.toUpperCase()) {
    case "GET": return data.get(key!) ?? null;
    case "EXISTS": return data.has(key!) ? 1 : 0;
    case "EXPIRE": return data.has(key!) ? 1 : 0;
    case "SET":
      if (opts.map((o) => o.toUpperCase()).includes("NX") && data.has(key!)) return null;
      data.set(key!, value!);
      return "OK";
    default: throw new Error(`unsupported ${op}`);
  }
}

before(async () => {
  server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => { body += c; });
    req.on("end", () => {
      calls++;
      if (req.headers.authorization !== "Bearer test-token" || req.url !== "/pipeline") { res.writeHead(401).end(); return; }
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify((JSON.parse(body) as string[][]).map((c) => ({ result: run(c) }))));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address() as { port: number };
  process.env.KV_REST_API_URL = `http://127.0.0.1:${port}`;
  process.env.KV_REST_API_TOKEN = "test-token";
});
after(() => server.close());

const head = () => [...data.keys()].find((k) => k.endsWith(":head"))!;
const copyKey = (v: number) => head().replace(/:head$/, `:v${v}`);

test("the store is saved to Redis and reloaded by a fresh server copy", async () => {
  const { sync, saveStore, transact, saveDocumentBytes, documentBytes, discardLocal } = await import("../src/lib/data/persist.ts");
  const { db, localVersion, storeDocument } = await import("../src/lib/data/store.ts");
  const { propose, decide } = await import("../src/lib/data/store.ts");
  const { SERVICES } = await import("../src/lib/domain/reference.ts");
  const user = (id: string) => db().users.find((u) => u.id === id)!;

  // First run: sample data is saved as version 1.
  await sync();
  assert.equal(data.get(head()), "1");
  assert.equal(localVersion(), 1);

  // A change is saved as the next version; a fresh copy (another server) sees it.
  await transact(() => { db().designations.push("Sample designation"); });
  assert.equal(data.get(head()), "2");
  db().designations.length = 0;
  discardLocal();
  await sync();
  assert.ok(db().designations.includes("Sample designation"), "reloaded from Redis");

  // Two servers saving at once: the second save is refused, nothing is overwritten, and the change is retried on the newer data.
  const other = JSON.parse(data.get(copyKey(2))!) as { designations: string[] };
  other.designations.push("Saved by the other server");
  let attempts = 0;
  await transact(() => {
    attempts++;
    if (attempts === 1) data.set(copyKey(3), JSON.stringify(other)); // the other server wins version 3 meanwhile
    db().designations.push("Saved by this server");
  });
  assert.equal(attempts, 2);
  assert.equal(data.get(head()), "4");
  assert.deepEqual(db().designations.slice(-2), ["Saved by the other server", "Saved by this server"]);

  // A stale copy cannot save over newer data.
  data.set(copyKey(5), data.get(copyKey(4))!);
  data.set(head(), "5");
  assert.equal(await saveStore(), false);

  // A refused change (a rule error) is not saved and the copy is reloaded.
  await assert.rejects(transact(() => { db().designations.push("Half-made"); throw new Error("refused"); }), /refused/);
  await sync();
  assert.ok(!db().designations.includes("Half-made"));

  // Approved time-limit changes survive a reload.
  const svc = SERVICES.find((s) => s.slug === "change-of-address")!;
  const base = svc.stages.map((s) => s.slaDays);
  await transact(() => {
    const p = propose(user("platform1"), { kind: "sla", service: svc.slug, days: base.map((d) => d + 2) }, "Charter revised");
    decide(user("platform2"), p.id, true, "");
  });
  svc.stages.forEach((s, i) => { s.slaDays = base[i]!; });
  discardLocal();
  await sync();
  assert.deepEqual(svc.stages.map((s) => s.slaDays), base.map((d) => d + 2));

  // Document files are stored apart from the store and loaded when opened.
  const PDF = new TextEncoder().encode("%PDF-1.4\n%x\n");
  const doc = await transact(async () => {
    const d = storeDocument(user("citizen1"), { service: "change-of-address", subject: "TN01EV2025", key: "address" }, "bill.pdf", PDF);
    await saveDocumentBytes(d);
    return d;
  });
  assert.ok(!data.get(copyKey(Number(data.get(head()))))!.includes("bytes"), "files are not inside the saved store");
  discardLocal();
  await sync();
  const loaded = db().documents.find((d) => d.id === doc.id)!;
  assert.equal(loaded.bytes, undefined);
  assert.deepEqual(await documentBytes(loaded), PDF);
  assert.ok(calls > 0);
});
