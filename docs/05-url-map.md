# URL map

| Purpose | Today | Proposed |
| --- | --- | --- |
| Home | `/vahanservice/vahan/ui/statevalidation/homepage.xhtml` | `/{lang}` |
| Services | `/en/content/{slug}` and separate apps | `/{lang}/services`, `/{lang}/services/{slug}` |
| Offices | Dashboard filter | `/{lang}/offices?state=TN` |
| Tracking | Several status checkers | `/{lang}/track?no={applicationNo}` |
| Officer work | Separate logins | `/{lang}/workbench`, `/{lang}/workbench/{applicationNo}` |
| Licence services | Separate licence portal | `/{lang}/services?category=licence` |
| Dealer desk | Separate dealer login | `/{lang}/services?category=new` |
| Tax, challans and tolls | Separate tax, e-challan and toll sites | `/{lang}/dues` |
| Forest and hill route passes | District and forest department sites | `/{lang}/passes?route=&vehicle=&date=&entry=` |
| Forest checkpost | Paper registers at checkposts | `/{lang}/checkpost?route=&q=` |
| Staff, reporting lines and discipline | Paper files and orders | `/{lang}/staff` |
| 360° view and attention notes (leader, Transport Commissioner, vigilance; office head for own office) | – | `/{lang}/insights?node=region:tn\|office:TN64\|officer:<id>&dept=rc&desk=approver&days=90` |
| Platform administration | Separate admin consoles per module | `/{lang}/platform?tab=approvals\|people\|limits\|places\|leaders\|history` |
| Who is responsible, by area | Not available | `/{lang}?region=` (home page) |
| Office reports | MIS reports in the back office | `/{lang}/reports?days=`, `/api/v1/reports/{services,officers,ageing,collections}.csv` |
| Document upload and viewing | Upload screens in each service | `POST /api/v1/documents`, `/api/v1/documents/{id}` |
| Administration | Separate logins | `/{lang}/admin` |
| Officer's own record | n/a | `/{lang}/record` |
| Lender and buyer confirmations | Signed paper forms | `/{lang}/consents` |
| Profile and settings | Separate account pages | `/{lang}/profile` |
| Foreign nationals and OCI cardholders | n/a | `/{lang}/foreigners?vehicle=&state=&licence=&entered=` |
| Health | n/a | `/api/v1/health` |
| Offices API | n/a | `/api/v1/offices/{state}` |

Rules: lower-case nouns, no technology names or file extensions, no session identifiers in URLs, versioned APIs, language as the first segment.

A file is shown only to its applicant, staff of the handling office, and oversight roles.
