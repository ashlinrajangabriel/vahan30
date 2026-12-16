# URL map

| Purpose | Today | Proposed |
| --- | --- | --- |
| Home | `/vahanservice/vahan/ui/statevalidation/homepage.xhtml` | `/{lang}` |
| Services | `/en/content/{slug}` and separate apps | `/{lang}/services`, `/{lang}/services/{slug}` |
| Offices | Dashboard filter | `/{lang}/offices?state=TN` |
| Tracking | Several status checkers | `/{lang}/track?no={applicationNo}` |
| Officer work | Separate logins | `/{lang}/workbench` |
| Administration | Separate logins | `/{lang}/admin` |
| Demo roles | n/a | `/{lang}/demo` (demo mode only) |
| Health | n/a | `/api/v1/health` |
| Offices API | n/a | `/api/v1/offices/{state}` |

Rules: lower-case nouns, no technology names or file extensions, no session identifiers in URLs, versioned APIs, language as the first segment.

A file is shown only to its applicant, staff of the handling office, and oversight roles.
