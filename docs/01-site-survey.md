# Site survey

Method: read-only review of publicly reachable pages in December 2026. No login, no form submissions with personal data, no acceptance of portal terms, no security testing.

## Landscape

`parivahan.gov.in` is a Drupal content portal. It links out to 30+ separate applications, each with its own path style, look and often its own login.

| Area | URL pattern | Technology seen |
| --- | --- | --- |
| Information portal | `parivahan.gov.in/en/content/<slug>`, `/hi` | Drupal CMS |
| Citizen services (Vahan 4.0) | `vahan.parivahan.gov.in/vahanservice/vahan/ui/<area>/<page>.xhtml` | Java, JSF, PrimeFaces, Bootstrap 4 |
| Public dashboard (legacy) | `vahan.parivahan.gov.in/vahan4dashboard/vahan/dashboardview.xhtml` | JSF, older PrimeFaces, Bootstrap 3 |
| Public dashboard (new) | `analytics.parivahan.gov.in/analytics` | Separate analytics app |
| Other services | `/nrservices`, `/paidnrservices`, `/npermit`, `/aitp`, `/vahantc`, `/vahanauc`, `/vahangreensewa`, `/vehiclerecall`, `/makermodel`, `/sldmaker`, `/vltdmaker`, `/cngmaker`, `/AFMS` | Mostly JSF; some single-page apps |
| Sister systems | `sarathi.`, `fancy.`, `puc.`, `echallan.`, `vscrap.`, `services.`, `mparivahan.` | Mixed |

## Citizen entry flow today

1. A pop-up notice covers the home page.
2. Choose "by registration number" or "by registering authority".
3. Choose state (and office).
4. Tick acceptance of privacy policy and terms.
5. Proceed to a service menu that differs by state (3 to 28 services listed).

## Scale indicators (public dashboard)

- 36 states/UTs, about 1,470 live registering offices
- About 46 crore vehicle registrations and 183 crore transactions to date
- About 3.2 crore registrations and 10.5 crore transactions in 2026 (year to date)

That is roughly 3 lakh transactions a day on average. Peak load will be several times higher.

## Languages

The service portal loads the Bhashini website translation plug-in, which offers English plus 22 Indian languages and about 30 foreign languages. It is machine translation applied in the browser. See `data/reference/languages.json`.

## Observed engineering issues

- Server-rendered JSF with a large view-state round trip for small interactions, which ties users to server sessions and sticky load balancing.
- Different major versions of the same UI libraries across apps; some are past end of life.
- Zoom disabled on mobile; no page language declared; no top-level heading on the service home page.
- F5, Ctrl+F5 and right-click disabled on service pages, with a "best viewed in Google Chrome" notice.
- About 80 requests and 1.1 MB (compressed) for the service home page.
- Legacy dashboard announces discontinuation "after 15 August 2026" but was still being served in December 2026.
- Placeholder "lorem ipsum" style text on a live portal page (Other Services: permit cards).
- Script errors in the browser console on the legacy dashboard.
- Informational pages and transaction pages live in different systems, so rules and actions drift apart.
