/**
 * Registration of vehicles that are not yet on this state's register: new
 * vehicles sold by a dealer, temporary registration, and vehicles arriving
 * from another state with a no-objection certificate.
 */
import { addressChecks, identityChecks, type Applicant, type Check } from "./requirements.ts";

/** A new vehicle in a dealer's stock, as the maker's type-approval data and the sale invoice describe it. */
export interface NewVehicle {
  chassis: string;
  engine: string;
  model: string;
  use: "private" | "transport";
  fuel: "petrol" | "diesel" | "cng" | "electric";
  dealerId: string;
  /** Set at sale. */
  invoiceNo: string | null;
  /** Policy issued by the insurer at sale; null until then. */
  insuranceUntil: string | null;
  /** Fully built vehicles need no body; a chassis sold for body building does. */
  bodyBuilt: boolean;
  tempRegNo: string | null;
  tempUntil: string | null;
}

/** A vehicle registered in another state whose owner has moved here. */
export interface OtherStateVehicle {
  regNo: string;
  ownerId: string;
  model: string;
  use: "private" | "transport";
  fuel: "petrol" | "diesel" | "cng" | "electric";
  insuranceUntil: string;
  pucUntil: string | null;
  financierId: string | null;
  /** No-objection certificate issued by the registering state for this one, if any. */
  noc: { to: string; issuedAt: string } | null;
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

export function newVehicleChecks(service: string, v: NewVehicle, answers: Record<string, string>, now = new Date()): Check[] {
  const checks: Check[] = [
    { key: "rc", label: "Vehicle details", status: "on_record", detail: `${v.model}, chassis ${v.chassis}, engine ${v.engine}. From the maker's type-approval data; nothing to type.` },
  ];
  if (v.tempRegNo && service === "temporary-registration") {
    checks.push({ key: "temp", label: "Temporary registration", status: "blocked", detail: `Already issued: ${v.tempRegNo}, valid until ${day(v.tempUntil!)}.` });
  }
  checks.push(v.invoiceNo
    ? { key: "invoice", label: "Sale invoice", status: "on_record", detail: `Invoice ${v.invoiceNo}, sent electronically by the dealer.` }
    : { key: "invoice", label: "Sale invoice", status: "blocked", detail: "No invoice recorded. Record the sale first." });
  checks.push(v.insuranceUntil && new Date(v.insuranceUntil) >= now
    ? { key: "insurance", label: "Insurance", status: "on_record", detail: `Policy reported by the insurer, valid until ${day(v.insuranceUntil)}.` }
    : { key: "insurance", label: "Insurance", status: "blocked", detail: "No valid policy from the insurer yet." });
  checks.push({ key: "buyer_mobile", label: "Buyer's registered mobile number", status: "upload", detail: "The buyer confirms the details and address online." });
  checks.push({ key: "buyer", label: "Buyer confirmation", status: "consent", detail: "The buyer signs in and confirms. No forms to sign at the dealer.", party: "buyer" });
  if (service === "new-registration") {
    checks.push({ key: "tax", label: "Road tax and fee", status: "on_record", detail: "Worked out from the invoice and paid online with the request (simulated)." });
    checks.push(v.bodyBuilt
      ? { key: "inspection", label: "Vehicle inspection", status: "not_needed", detail: "Fully built new vehicles registered at the dealer need no inspection visit." }
      : { key: "inspection", label: "Vehicle inspection", status: "visit", detail: "The body was built after sale, so an inspector checks it once." });
    checks.push({ key: "plate", label: "High-security number plate", status: "on_record", detail: "The dealer fits it once the number is assigned." });
  } else {
    checks.push({ key: "validity", label: "Validity", status: "on_record", detail: answers.why === "body"
      ? "Six months, so the body can be built."
      : "One month, to register in the buyer's state." });
  }
  return checks;
}

export function reRegistrationChecks(v: OtherStateVehicle, state: string, answers: Record<string, string>, applicant: Applicant, now = new Date()): Check[] {
  const checks: Check[] = [
    { key: "rc", label: "Vehicle and owner details", status: "on_record", detail: `${v.model}, ${v.regNo}. Read from the national register; nothing to upload.` },
    ...identityChecks(applicant, now),
  ];
  checks.push(v.noc?.to === state
    ? { key: "noc", label: "No-objection certificate", status: "on_record", detail: `Issued online by the registering state on ${day(v.noc.issuedAt)}. No paper to carry.` }
    : { key: "noc", label: "No-objection certificate", status: "blocked", detail: `None issued for ${state}. Apply for one in the state where the vehicle is registered.` });
  checks.push(new Date(v.insuranceUntil) >= now
    ? { key: "insurance", label: "Insurance", status: "on_record", detail: `Valid until ${day(v.insuranceUntil)}.` }
    : { key: "insurance", label: "Insurance", status: "blocked", detail: "Expired. Renew it, then apply." });
  if (v.fuel === "electric") checks.push({ key: "puc", label: "Pollution (PUC) certificate", status: "not_needed", detail: "Battery-electric vehicles are exempt." });
  else checks.push(v.pucUntil && new Date(v.pucUntil) >= now
    ? { key: "puc", label: "Pollution (PUC) certificate", status: "on_record", detail: `Valid until ${day(v.pucUntil)}.` }
    : { key: "puc", label: "Pollution (PUC) certificate", status: "blocked", detail: "Not valid. Get tested, then apply." });
  checks.push(v.financierId
    ? { key: "lender", label: "Lender no-objection", status: "consent", detail: "The lender confirms online.", party: "financier" }
    : { key: "lender", label: "Lender no-objection", status: "not_needed", detail: "No loan is recorded." });
  checks.push({ key: "tax", label: "Road tax for this state", status: "on_record", detail: "Worked out for the vehicle's age and paid online with the request (simulated). Claim the old state's refund there." });
  checks.push(...addressChecks(applicant, answers.aadhaar === "yes", null));
  checks.push({ key: "inspection", label: "Chassis and engine check", status: "visit", detail: "An inspector matches the numbers once. Book one slot." });
  return checks;
}
