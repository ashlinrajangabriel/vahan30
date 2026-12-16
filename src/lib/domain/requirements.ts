/**
 * Works out what an application actually needs from what the register already
 * holds. The applicant is asked only for what no government system has.
 */
export interface VehicleRecord {
  regNo: string;
  ownerId: string;
  /** As printed on the certificate. */
  ownerName: string;
  fatherName: string;
  address: string;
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
  /** Licence under the rent-a-cab or rent-a-motorcycle scheme, for rental fleet vehicles. */
  rentalLicence: string | null;
  /** Set when this state has issued a no-objection certificate for moving the vehicle elsewhere. */
  noc?: { to: string; issuedAt: string };
}

export type CheckStatus = "on_record" | "upload" | "consent" | "visit" | "blocked" | "not_needed";

export interface Check {
  key: string;
  label: string;
  status: CheckStatus;
  detail: string;
  /** A new value for the register, when the check supplies one. */
  value?: string;
  /** Who must confirm online, for consent checks. */
  party?: "financier" | "buyer";
  /** The uploaded document, for items that need one. */
  doc?: string;
}

/** What Aadhaar e-KYC returns with the holder's consent. Care-of is often "S/O <father's name>" but may be empty. */
export interface AadhaarRecord {
  name: string;
  careOf: string | null;
  address: string;
}

/** How the applicant's identity is verified. Aadhaar stays voluntary; the other two come from Ministry of Home Affairs records. */
export type IdentityKind = "aadhaar" | "oci" | "foreign_resident";

export interface Applicant {
  kind: IdentityKind;
  /** Present only if the person holds Aadhaar and consents to e-KYC. */
  aadhaar: AadhaarRecord | null;
  /** Visa and FRRO registration end date, for foreign residents. */
  visaUntil: string | null;
}

export const CITIZEN: Applicant = { kind: "aadhaar", aadhaar: null, visaUntil: null };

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
  "no-objection-certificate": [{ name: "to_state", label: "Moving the vehicle to which state?", options: [
    { value: "KA", label: "Karnataka" }, { value: "KL", label: "Kerala" }, { value: "AP", label: "Andhra Pradesh" }, { value: "MH", label: "Maharashtra" }, { value: "DL", label: "Delhi" },
  ] }],
  "temporary-registration": [{ name: "why", label: "Why is temporary registration needed?", options: [
    { value: "other_state", label: "Buyer will register in another state" }, { value: "body", label: "Body is still to be built" },
  ] }],
  "re-registration": [{ name: "aadhaar", label: "Is your address here already on your Aadhaar?", options: yesNo }],
  "learner-licence": [
    { name: "class", label: "Which vehicle?", options: [{ value: "LMV", label: "Car (LMV)" }, { value: "MCWG", label: "Motorcycle with gear (MCWG)" }] },
    { name: "aadhaar", label: "Is your current address on your Aadhaar?", options: yesNo },
  ],
  "driving-test": [{ name: "school", label: "Did you finish a course at an accredited driver training centre?", options: [{ value: "no", label: "No" }, { value: "yes", label: "Yes" }] }],
  "dl-renewal": [{ name: "over40", label: "Are you 40 or older?", options: [{ value: "no", label: "No" }, { value: "yes", label: "Yes" }] }],
  "duplicate-dl": [{ name: "reason", label: "What happened to the licence card?", options: [
    { value: "lost", label: "Lost" }, { value: "stolen", label: "Stolen" }, { value: "damaged", label: "Damaged or unreadable" },
  ] }],
  "dl-address-change": [{ name: "aadhaar", label: "Is the new address already on your Aadhaar?", options: yesNo }],
  "name-correction": [
    { name: "field", label: "What needs to change?", options: [
      { value: "name", label: "Owner's name" }, { value: "father", label: "Father's or spouse's name" },
    ] },
    { name: "aadhaar", label: "Is it already correct on your Aadhaar?", options: yesNo },
  ],
};

/** Questions that apply to this applicant; Aadhaar questions are skipped for people without Aadhaar. */
export const questionsFor = (service: string, applicant: Applicant) =>
  (QUESTIONS[service] ?? []).filter((q) => q.name !== "aadhaar" || applicant.aadhaar);

/** Keeps only known answers, falling back to the first option; no Aadhaar means "no". */
export function cleanAnswers(service: string, raw: Record<string, string | undefined>, applicant: Applicant = CITIZEN): Record<string, string> {
  const answers = Object.fromEntries((QUESTIONS[service] ?? []).map((q) =>
    [q.name, q.options.find((o) => o.value === raw[q.name])?.value ?? q.options[0]!.value]));
  if (!applicant.aadhaar && "aadhaar" in answers) answers.aadhaar = "no";
  return answers;
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

const NEEDS_INSURANCE = ["duplicate-rc", "change-of-address", "transfer-of-ownership", "renewal-of-registration", "no-objection-certificate", "remove-hypothecation"];
const NEEDS_PUC = ["duplicate-rc", "change-of-address", "transfer-of-ownership", "renewal-of-registration", "no-objection-certificate"];
const NEEDS_FITNESS = ["duplicate-rc", "change-of-address", "transfer-of-ownership", "no-objection-certificate"];
const NEEDS_TAX = ["transfer-of-ownership", "renewal-of-registration", "no-objection-certificate"];
const NEEDS_LENDER = ["duplicate-rc", "change-of-address", "transfer-of-ownership", "no-objection-certificate", "remove-hypothecation"];

/** Identity rows for people without Aadhaar, from Ministry of Home Affairs records. */
export function identityChecks(applicant: Applicant, now = new Date()): Check[] {
  if (applicant.kind === "oci") {
    return [{ key: "identity", label: "Identity", status: "on_record", detail: "OCI card checked against the Ministry of Home Affairs record (simulated). No FRRO registration needed." }];
  }
  if (applicant.kind === "foreign_resident") {
    if (!applicant.visaUntil || new Date(applicant.visaUntil) < now) {
      return [{ key: "identity", label: "Visa and FRRO registration", status: "blocked", detail: "Your visa or residence registration has expired. Renew it on e-FRRO, then apply." }];
    }
    return [{ key: "identity", label: "Identity", status: "on_record", detail: `Passport, visa and FRRO registration checked against the immigration record (simulated); valid until ${day(applicant.visaUntil)}.` }];
  }
  return [];
}

/** Address rows shared by services that print an address: Aadhaar if it holds one, else a typed address and proof. */
export function addressChecks(applicant: Applicant, useAadhaar: boolean, current: string | null): Check[] {
  const a = applicant.aadhaar;
  if (useAadhaar && a) {
    if (current !== null && a.address === current) return [{ key: "new_address", label: "Address", status: "blocked", detail: "Your record already shows your Aadhaar address." }];
    return [{ key: "new_address", label: "Address", status: "on_record", detail: `From Aadhaar e-KYC with your consent (simulated): ${a.address}`, value: a.address }];
  }
  return [
    { key: "new_address", label: "Address", status: "upload", detail: "Type it as it should be printed." },
    { key: "address", label: "Proof of address", status: "upload", detail: applicant.kind === "foreign_resident"
      ? "Your e-FRRO registration number (it carries your Indian address) or a rent agreement number."
      : "Number of a rent agreement, utility bill or passport." },
  ];
}

export function requirements(
  service: string,
  v: VehicleRecord,
  answers: Record<string, string>,
  applicant: Applicant = CITIZEN,
  now = new Date(),
): Check[] {
  const aadhaar = applicant.aadhaar;
  const checks: Check[] = [{ key: "rc", label: "Vehicle and owner details", status: "on_record",
    detail: `${v.description}. Read from the register; nothing to type or upload.` }];
  const add = (key: string, label: string, status: CheckStatus, detail: string, party?: Check["party"], value?: string) =>
    checks.push({ key, label, status, detail, ...(party && { party }), ...(value && { value }) });
  checks.push(...identityChecks(applicant, now));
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
      add("police", answers.reason === "stolen" ? "Copy of the police FIR" : "Copy of the police lost-document report", "upload",
        "File it with the police, online where your state allows.");
    }
    add("affidavit", "Stamp-paper affidavit", "not_needed", "Not asked here. Some states may require one; to be confirmed.");
  }
  if (service === "change-of-address") {
    if (answers.aadhaar === "yes" && aadhaar) {
      if (aadhaar.address === v.address) add("new_address", "New address", "blocked", "The certificate already shows your Aadhaar address.");
      else add("new_address", "New address", "on_record", `From Aadhaar e-KYC with your consent (simulated): ${aadhaar.address}`, undefined, aadhaar.address);
    } else {
      add("new_address", "New address", "upload", "Type it as it should be printed.");
      add("address", "Proof of new address", "upload", applicant.kind === "foreign_resident"
        ? "Your e-FRRO registration number (it carries your Indian address) or a rent agreement number."
        : "Number of a rent agreement, utility bill or passport.");
    }
  }
  if (service === "name-correction") {
    const father = answers.field === "father";
    const label = father ? "Father's or spouse's name" : "Owner's name";
    const current = father ? v.fatherName : v.ownerName;
    // Aadhaar care-of usually reads "S/O Name"; the relation prefix is dropped.
    const fromAadhaar = !aadhaar ? null : father ? aadhaar.careOf?.replace(/^(S|D|W|C)\/O\s*/i, "") ?? null : aadhaar.name;
    if (answers.aadhaar === "yes" && fromAadhaar) {
      if (fromAadhaar === current) add("new_value", label, "blocked", `The certificate already reads "${current}", as on Aadhaar.`);
      else add("new_value", label, "on_record", `Aadhaar shows "${fromAadhaar}"; the certificate reads "${current}". Matched with your consent (simulated); no document needed.`, undefined, fromAadhaar);
    } else {
      add("new_value", `Correct ${label.toLowerCase()}`, "upload",
        answers.aadhaar === "yes" ? "Your Aadhaar has no care-of entry, so type it and give proof." : `The certificate reads "${current}".`);
      add("proof", "Proof of the correct name", "upload", applicant.kind !== "aadhaar"
        ? `Your passport number${applicant.kind === "oci" ? " or OCI card number" : ""}; the name must match it.`
        : father
          ? "Number of a birth certificate, passport or marriage certificate."
          : "Number of a passport, gazette notification or marriage certificate.");
    }
  }
  if (service === "transfer-of-ownership") {
    add("buyer_mobile", "Buyer's registered mobile number", "upload", "The buyer gets a request to confirm online.");
    add("buyer", "Buyer confirmation", "consent", "The buyer signs in and confirms. Neither side visits the office.", "buyer");
  }
  if (service === "no-objection-certificate" && v.noc) add("noc", "No-objection certificate", "blocked", `Already issued for ${v.noc.to} on ${day(v.noc.issuedAt)}.`);
  if (service === "renewal-of-registration") {
    if (v.use === "transport") add("use", "Transport vehicle", "blocked", "Transport vehicles renew the fitness certificate instead.");
    add("inspection", "Vehicle inspection", "visit", "An inspector must see the vehicle. Book one slot.");
  }
  return checks;
}
