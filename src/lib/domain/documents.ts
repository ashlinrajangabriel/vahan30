import { RuleError, type Application, type User } from "./types.ts";

/** Items that need a scanned document or photo, not just a typed value. */
export const FILE_ITEMS = new Set(["address", "proof", "damaged", "police", "passport"]);
export const isFileItem = (key: string) => FILE_ITEMS.has(key);

export const MAX_BYTES = 2_000_000;
export const DOC_TYPES = { "application/pdf": "PDF", "image/jpeg": "JPEG", "image/png": "PNG" } as const;
export type DocType = keyof typeof DOC_TYPES;

/** Officers who decide files at the office the file belongs to. */
const REVIEWERS = ["clerk", "inspector", "approver", "rto", "vigilance"];

export interface StoredDocument {
  id: string;
  ownerId: string;
  service: string;
  /** Vehicle, chassis or licence number the request is about. */
  subject: string;
  key: string;
  name: string;
  type: DocType;
  size: number;
  sha256: string;
  /** The file itself. Kept out of the saved store and stored apart; loaded on demand. */
  bytes?: Uint8Array;
  uploadedAt: string;
  /** Set when the document is attached to an application. */
  appNo: string | null;
  /** Every time someone opened it: who and when. */
  views: { by: string; at: string }[];
}

/** The type is read from the file's first bytes, never from its name or the browser's claim. */
export function sniff(bytes: Uint8Array): DocType | null {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (starts(0x25, 0x50, 0x44, 0x46, 0x2d)) return "application/pdf";
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  return null;
}

export function checkFile(bytes: Uint8Array): DocType {
  if (bytes.length === 0) throw new RuleError("Choose a file.");
  if (bytes.length > MAX_BYTES) throw new RuleError("The file is over 2 MB. Scan at a lower resolution or as a PDF.");
  const type = sniff(bytes);
  if (!type) throw new RuleError("Only PDF, JPEG or PNG files are accepted.");
  return type;
}

/** A clean file name for display and download headers. */
export function safeName(name: string): string {
  return (name.split(/[\\/]/).pop() ?? "").replace(/[^\w.\- ]+/g, "_").replace(/^[.\s]+/, "").slice(0, 80) || "document";
}

/** The applicant who uploaded it; officers at the file's office once it is attached. Nobody else. */
export function canView(user: User | undefined, doc: StoredDocument, app: Application | undefined): boolean {
  if (!user?.active) return false;
  if (doc.ownerId === user.id) return true;
  return !!app && doc.appNo === app.no && REVIEWERS.includes(user.role) && user.office === app.office;
}

export const sizeText = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`);
