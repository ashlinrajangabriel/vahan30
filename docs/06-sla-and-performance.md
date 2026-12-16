# SLA and performance policy (proposal)

## SLA clock

- Each stage has a limit in working days (Sundays and configured holidays excluded).
- The clock pauses while a file is with the applicant.
- A stage affected by a recorded system outage is not counted against the officer.
- States: on track, at risk (75% of time used), breached.
- Breach escalates to the next supervising role.

## Performance signals

Calculated over a rolling window. Defaults, all configurable:

| Signal | Condition |
| --- | --- |
| Coaching | breach rate above 10% with at least 20 closed stages |
| Review | breach rate above 25% with at least 20 closed stages, or 3 confirmed complaints |

A signal opens nothing by itself. A person reviews the context first, including workload, staffing and outages. Unconfirmed or dismissed complaints never count.

## Case process

```
review -> improvement plan (90 days, check-ins at 30/60/90)
            -> met: closed
            -> not met: show-cause notice -> written reply -> hearing
                 -> retain: closed
                 -> separate: order by appointing authority -> appeal period (30 days)
                      -> offboarded: access removed, open files reassigned, vacancy created
```

Safeguards:

- Software never separates anyone. Every step needs a named role and a written reason.
- The person who opens a case cannot issue the final order.
- Offboarding is blocked until the appeal period has passed.
- Government employees are covered by constitutional protections and service rules (for the Union, Article 311 and the CCS (CCA) Rules; states have equivalents). The department's legal wing must map these steps to the applicable rules before use. Contract staff follow their contract terms.

## Citizen escalation

| Level | Holder | Time to act |
| --- | --- | --- |
| 1 | Office head (RTO) of the file's office | 2 working days |
| 2 | Transport Commissioner | 2 working days |
| 3 | Grievance and vigilance cell | Until resolved |

Available to the applicant only after the stage's due date. Actions recorded at
each level are shown to the applicant. The escalation closes only when the file
moves. Code: [escalation.ts](../src/lib/domain/escalation.ts).
