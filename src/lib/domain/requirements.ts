/**
 * Works out what an application actually needs from what the register already
 * holds. The applicant is asked only for what no government system has.
 */
export interface VehicleRecord {
  regNo: string;
  ownerId: string;
  description: string;
  use: "private" | "transport";
  fuel: "petrol" | "diesel" | "cng" | "electric";
  registrationUntil: string;
  insuranceUntil: string;
  /** Null for battery-electric vehicles, which need none. */
  pucUntil: string | null;
  /** Null for private vehicles, which hold no fitness certificate. */
  fitnessUntil: string | null;
  taxUntil: string;
  /** User id of the lender recorded on the certificate. */
  financierId: string | null;
}

export type CheckStatus = "on_record" | "upload" | "consent" | "visit" | "blocked" | "not_needed";

export interface Check {
  key: string;
  label: string;
  status: CheckStatus;
  detail: string;
  /** Who must confirm online, for consent checks. */
  party?: "financier" | "buyer";
}

export interface Question {
  name: string;
  label: string;
  options: { value: string; label: string }[];
}

const yesNo = [{ value: "yes", label: "Yes" }, { value: "no", label: "No" }];

export const QUESTIONS: Record<string, Question[]> = {
  "duplicate-rc": [{ name: "reason", label: "What happened to the certificate?", options: [
    { value: "lost", label: "Lost" }, { value: "stolen", label: "Stolen" }, { value: "damaged", label: "Damaged or torn" }, { value: "faded", label: "Faded or unreadable" },
  ] }],
  "change-of-address": [{ name: "aadhaar", label: "Is the new address already on your Aadhaar?", options: yesNo }],
  "name-correction": [{ name: "kind", label: "What needs to change?", options: [
    { value: "spelling", label: "Spelling mistake in my name" }, { value: "legal", label: "I legally changed my name" },
  ] }],
};

/** Keeps only known answers, falling back to the first option. */
export function cleanAnswers(service: string, raw: Record<string, string | undefined>): Record<string, string> {
  return Object.fromEntries((QUESTIONS[service] ?? []).map((q) =>
    [q.name, q.options.find((o) => o.value === raw[q.name])?.value ?? q.options[0]!.value]));
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

const NEEDS_INSURANCE = ["duplicate-rc", "change-of-address", "transfer-of-ownership", "renewal-of-registration", "no-objection-certificate", "remove-hypothecation"];
const NEEDS_PUC = ["duplicate-rc", "change-of-address", "transfer-of-ownership", "renewal-of-registration", "no-objection-certificate"];
const NEEDS_FITNESS = ["duplicate-rc", "change-of-address", "transfer-of-ownership", "no-objection-certificate"];
const NEEDS_TAX = ["transfer-of-ownership", "renewal-of-registration", "no-objection-certificate"];
const NEEDS_LENDER = ["duplicate-rc", "change-of-address", "transfer-of-ownership", "no-objection-certificate", "remove-hypothecation"];

export function requirements(service: string, v: VehicleRecord, answers: Record<string, string>, now = new Date()): Check[] {
  const checks: Check[] = [{ key: "rc", label: "Vehicle and owner details", status: "on_record",
    detail: `${v.description}. Read from the register; nothing to type or upload.` }];
  const add = (key: string, label: string, status: CheckStatus, detail: string, party?: Check["party"]) =>
    checks.push({ key, label, status, detail, ...(party && { party }) });
  const validity = (key: string, label: string, until: string, fix: string) =>
    new Date(until) >= now
      ? add(key, label, "on_record", `Valid until ${day(until)}.`)
      : add(key, label, "blocked", `Expired on ${day(until)}. ${fix}`);

  if (NEEDS_INSURANCE.includes(service)) validity("insurance", "Insurance", v.insuranceUntil, "Renew the policy, then apply.");
  if (NEEDS_PUC.includes(service)) {
    if (v.fuel === "electric") add("puc", "Pollution (PUC) certificate", "not_needed", "Battery-electric vehicles are exempt.");
    else if (v.pucUntil) validity("puc", "Pollution (PUC) certificate", v.pucUntil, "Get tested at a PUC centre, then apply.");
    else add("puc", "Pollution (PUC) certificate", "blocked", "None on record. Get tested at a PUC centre.");
  }
  if (NEEDS_FITNESS.includes(service)) {
    if (v.use === "private") add("fitness", "Fitness certificate", "not_needed", "Only transport vehicles hold one.");
    else if (v.fitnessUntil) validity("fitness", "Fitness certificate", v.fitnessUntil, "Renew fitness, then apply.");
    else add("fitness", "Fitness certificate", "blocked", "None on record for this transport vehicle.");
  }
  if (NEEDS_TAX.includes(service)) validity("tax", "Road tax", v.taxUntil, "Pay the tax, then apply.");

  if (service === "add-hypothecation") {
    if (v.financierId) add("lender", "Lender", "blocked", "A loan is already recorded. Remove it first.");
    else add("lender", "Lender confirmation", "consent", "The lender confirms the loan online. No signed form to carry.", "financier");
  } else if (service === "remove-hypothecation" && !v.financierId) {
    add("lender", "Lender", "blocked", "No loan is recorded on this vehicle.");
  } else if (NEEDS_LENDER.includes(service)) {
    if (v.financierId) add("lender", "Lender no-objection", "consent", "The lender confirms online. No paper NOC to collect.", "financier");
    else add("lender", "Lender no-objection", "not_needed", "No loan is recorded on this vehicle.");
  }

  if (service === "duplicate-rc") {
    if (answers.reason === "damaged" || answers.reason === "faded") {
      add("damaged", "Photo of the old certificate", "upload", "Post the old card back when the new one arrives.");
      add("police", "Police report", "not_needed", "Only when the certificate is lost or stolen.");
    } else {
      add("police", answers.reason === "stolen" ? "Police FIR number" : "Police lost-document report number", "upload",
        "File it with the police, online where your state allows.");
    }
    add("affidavit", "Stamp-paper affidavit", "not_needed", "Not asked here. Some states may require one; to be confirmed.");
  }
  if (service === "change-of-address") {
    if (answers.aadhaar === "yes") add("address", "New address", "on_record", "Fetched from Aadhaar with your consent (simulated here).");
    else add("address", "Proof of new address", "upload", "For example a rent agreement or utility bill.");
  }
  if (service === "name-correction") {
    if (answers.kind === "legal") add("name", "Gazette notification or marriage certificate number", "upload", "Proof of the legal change.");
    else add("name", "Correct spelling", "on_record", "Matched with Aadhaar with your consent (simulated here).");
  }
  if (service === "transfer-of-ownership") {
    add("buyer", "Buyer confirmation", "consent", "The buyer signs in and confirms. Neither side visits the office.", "buyer");
  }
  if (service === "renewal-of-registration") {
    if (v.use === "transport") add("use", "Transport vehicle", "blocked", "Transport vehicles renew the fitness certificate instead.");
    add("inspection", "Vehicle inspection", "visit", "An inspector must see the vehicle. Book one slot.");
  }
  return checks;
}
