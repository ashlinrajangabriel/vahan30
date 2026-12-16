import { createHash } from "node:crypto";
import { cache } from "react";
import type { StoredDocument } from "../domain/documents.ts";
import { localVersion, reseed, restore, setLocalVersion, SHAPE, snapshot } from "./store.ts";

/**
 * Keeps the demo store in Redis, so it survives restarts and is shared by every server copy.
 * Uses the Upstash REST interface (what Vercel's Redis integration provides) over plain fetch.
 * Without the environment variables the store stays in memory, as before.
 *
 * Each save writes a new numbered copy with "set if not exists", so two servers saving at once
 * cannot both win: the loser reloads and runs the change again on the newer data.
 */
const url = () => process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const token = () => process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
export const persistent = () => !!(url() && token());

// A change to the store's shape (a new release with new data) starts a fresh store under new keys.
const ns = `vahan30:${createHash("sha256").update(SHAPE).digest("hex").slice(0, 10)}`;
const KEY = { head: `${ns}:head`, copy: (v: number) => `${ns}:v${v}`, doc: (id: string) => `vahan30:doc:${id}` };
const OLD_COPY_SECONDS = 900;
const DOC_SECONDS = 30 * 86_400;

type Reply = { result?: unknown; error?: string };
async function redis(...commands: (string | number)[][]): Promise<unknown[]> {
  const res = await fetch(`${url()}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" },
    body: JSON.stringify(commands),
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`Store unavailable (${res.status}).`);
  const replies = (await res.json()) as Reply[];
  const failed = replies.find((r) => r.error);
  if (failed) throw new Error(`Store error: ${failed.error}`);
  return replies.map((r) => r.result ?? null);
}

/** Brings this copy up to the latest saved store. Cheap when nothing changed: one small read. */
export async function sync(force = false): Promise<void> {
  if (!persistent()) return;
  const [head] = await redis(["GET", KEY.head]);
  if (head === null) return void (await start(1));
  const v = Number(head);
  if (!force && v === localVersion()) return;
  const [json] = await redis(["GET", KEY.copy(v)]);
  if (typeof json !== "string") return void (await start(v + 1));
  restore(json, v);
}

/** First run, or the saved copy is gone: start from the sample data and claim that version. */
async function start(v: number): Promise<void> {
  reseed();
  const [ok] = await redis(["SET", KEY.copy(v), snapshot(), "NX"]);
  if (ok !== "OK") return sync(true);
  await redis(["SET", KEY.head, String(v)]);
  setLocalVersion(v);
}

/** Once per request in pages; a fresh check in actions. */
export const loadStore = cache(() => sync());

/** Saves this copy as the next version. False when another server saved first; nothing is lost from the store. */
export async function saveStore(): Promise<boolean> {
  if (!persistent()) return true;
  const v = localVersion();
  if (v < 0) return false;
  const [ok] = await redis(["SET", KEY.copy(v + 1), snapshot(), "NX"]);
  if (ok !== "OK") {
    // Another server claimed the next version; make sure the pointer has caught up, then reload.
    const [next] = await redis(["EXISTS", KEY.copy(v + 1)]);
    if (next) await redis(["SET", KEY.head, String(v + 1)]);
    discardLocal();
    return false;
  }
  await redis(["SET", KEY.head, String(v + 1)], ["EXPIRE", KEY.copy(v), OLD_COPY_SECONDS]);
  setLocalVersion(v + 1);
  return true;
}

/** After a refused change the copy may hold half-made edits; reload it next time. */
export const discardLocal = () => setLocalVersion(-1);

/** Runs a change against the latest store and saves it, retrying if another server saved first. */
export async function transact<T>(work: () => T | Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    await sync(attempt > 0);
    let result: T;
    try {
      result = await work();
    } catch (error) {
      discardLocal();
      throw error;
    }
    if (await saveStore()) return result;
    if (attempt >= 3) throw new Error("The demo is busy. Please try again.");
  }
}

export async function saveDocumentBytes(doc: StoredDocument): Promise<void> {
  if (!persistent() || !doc.bytes) return;
  await redis(["SET", KEY.doc(doc.id), Buffer.from(doc.bytes).toString("base64"), "EX", DOC_SECONDS]);
}

export async function documentBytes(doc: StoredDocument): Promise<Uint8Array | null> {
  if (doc.bytes?.length) return doc.bytes;
  if (!persistent()) return null;
  const [b64] = await redis(["GET", KEY.doc(doc.id)]);
  if (typeof b64 !== "string") return null;
  doc.bytes = new Uint8Array(Buffer.from(b64, "base64"));
  return doc.bytes;
}
