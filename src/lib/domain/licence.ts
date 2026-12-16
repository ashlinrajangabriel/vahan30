import { addressChecks, identityChecks, type Applicant, type Check } from "./requirements.ts";

/** Driving licence register entries (held today in the separate licence system). */
export interface LicenceRecord {
  no: string;
  holderId: string;
  kind: "learner" | "driving";
  /** Vehicle classes, for example LMV (car) or MCWG (motorcycle with gear). */
  classes: string[];
  issuedAt: string;
  validUntil: string;
  address: string;
  /** International Driving Permit, issued to Indian licence holders travelling abroad. */
  idpUntil: string | null;
}

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });
const DAY = 86_400_000;

/** Learner's licence holders wait 30 days before the driving test (CMVR rule 15). */
export const TEST_WAIT_DAYS = 30;

/**
 * What a licence request needs. Licences are kept in their own register today;
 * the same rules engine reads it, so licence and vehicle services share one portal.
 */
export function licenceChecks(service: string, held: LicenceRecord[], answers: Record<string, string>, applicant: Applicant, now = new Date()): Check[] {
  const checks: Check[] = [...identityChecks(applicant, now)];
  const add = (c: Check) => checks.push(c);
  const driving = held.find((l) => l.kind === "driving");
  const learner = held.find((l) => l.kind === "learner");

  if (service === "learner-licence") {
    const cls = answers.class ?? "LMV";
    if (held.some((l) => l.classes.includes(cls))) add({ key: "class", label: `Licence for ${cls}`, status: "blocked", detail: "You already hold this class." });
    add({ key: "medical", label: "Health self-declaration (Form 1)", status: "on_record", detail: "Declared with this request; no doctor needed for a private licence." });
    checks.push(...addressChecks(applicant, answers.aadhaar === "yes", null));
    add(applicant.aadhaar
      ? { key: "test", label: "Rules test", status: "not_needed", detail: "Taken online from home, with Aadhaar face check. No office visit." }
      : { key: "test", label: "Rules test", status: "visit", detail: "Without Aadhaar the test is taken at the office. Book one slot." });
    return checks;
  }

  if (service === "driving-test") {
    if (!learner) add({ key: "learner", label: "Learner's licence", status: "blocked", detail: "Get a learner's licence first." });
    else if (new Date(learner.validUntil) < now) add({ key: "learner", label: "Learner's licence", status: "blocked", detail: `Expired on ${day(learner.validUntil)}. Apply again.` });
    else {
      const ready = new Date(Date.parse(learner.issuedAt) + TEST_WAIT_DAYS * DAY);
      add(ready > now
        ? { key: "learner", label: "Learner's licence", status: "blocked", detail: `The test opens on ${day(ready.toISOString())}, ${TEST_WAIT_DAYS} days after the learner's licence.` }
        : { key: "learner", label: "Learner's licence", status: "on_record", detail: `${learner.no}, ${learner.classes.join(", ")}, valid until ${day(learner.validUntil)}.` });
    }
    if (answers.school === "yes") {
      add({ key: "school", label: "Training centre certificate number", status: "upload", detail: "The centre's certificate replaces the test." });
      add({ key: "test", label: "Driving test", status: "not_needed", detail: "Exempt after a course at an accredited driver training centre." });
    } else {
      add({ key: "test", label: "Driving test", status: "visit", detail: "One test at the office or an automated track. Bring the vehicle." });
    }
    return checks;
  }

  if (!driving) {
    add({ key: "licence", label: "Driving licence", status: "blocked", detail: "No driving licence on record in your name." });
    return checks;
  }
  const lapsed = new Date(driving.validUntil) < now;
  add({ key: "licence", label: "Driving licence", status: "on_record", detail: `${driving.no}, ${driving.classes.join(", ")}, valid until ${day(driving.validUntil)}.` });

  if (service === "dl-renewal") {
    const opens = Date.parse(driving.validUntil) - 365 * DAY;
    if (now.getTime() < opens) checks[checks.length - 1] = { ...checks.at(-1)!, status: "blocked", detail: `Renewal opens on ${day(new Date(opens).toISOString())}, a year before expiry.` };
    add(answers.over40 === "yes"
      ? { key: "medical", label: "Medical certificate (Form 1A) number", status: "upload", detail: "Your doctor uploads it online and gives you the number." }
      : { key: "medical", label: "Medical certificate", status: "not_needed", detail: "Only from age 40." });
    if (now.getTime() > Date.parse(driving.validUntil) + 365 * DAY) add({ key: "test", label: "Driving test", status: "visit", detail: "Lapsed more than a year, so a test is needed again." });
    return checks;
  }
  if (lapsed && service !== "duplicate-dl") {
    checks[checks.length - 1] = { ...checks.at(-1)!, status: "blocked", detail: `Expired on ${day(driving.validUntil)}. Renew it first.` };
  }
  if (service === "duplicate-dl") {
    add(answers.reason === "damaged"
      ? { key: "police", label: "Police report", status: "not_needed", detail: "Only when the card is lost or stolen." }
      : { key: "police", label: answers.reason === "stolen" ? "Copy of the police FIR" : "Copy of the police lost-document report", status: "upload", detail: "File it with the police, online where your state allows." });
  }
  if (service === "dl-address-change") checks.push(...addressChecks(applicant, answers.aadhaar === "yes", driving.address));
  if (service === "international-permit") {
    if (applicant.kind !== "aadhaar") add({ key: "eligible", label: "Who can apply", status: "on_record", detail: "Any Indian licence holder, including OCI and foreign residents." });
    add({ key: "passport", label: "Passport photo page", status: "upload", detail: "The permit carries your passport details." });
    add({ key: "travel", label: "Country of travel", status: "upload", detail: "Some countries need a visa first; check before you go." });
    if (driving.idpUntil && new Date(driving.idpUntil) > now) add({ key: "idp", label: "Current permit", status: "blocked", detail: `You hold one until ${day(driving.idpUntil)}.` });
  }
  return checks;
}
