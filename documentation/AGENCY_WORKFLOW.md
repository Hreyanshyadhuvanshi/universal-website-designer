# Agency workflow (with today's tools)

"Manual" means no screen records it yet: keep it in one private note per customer, outside Git.

| # | Step | Where | Done when |
|---|---|---|---|
| 1 | Lead received | Agency site `/admin/leads` (not deployed yet) | Status "New" |
| 2 | Qualified | Same lead: note and status | "Contacted" or "Discussion", or "Rejected" with the reason |
| 3 | Requirements | `CLIENT_ONBOARDING_REQUIREMENTS.md`, manual | Customer has answered |
| 4 | Quotation | Quotations module (switch on first), else manual | Issued, saved as PDF, sent by a person |
| 5 | Approved | Quotation "accepted"; written yes kept; advance invoice | Advance received |
| 6 | Onboarding | Text, pictures and permissions collected | Checklist complete |
| 7 | Generation | Dashboard: new project, Generate | Preview opens |
| 8 | QA | Dashboard: Quality check; look at desktop and phone | No critical failure |
| 9 | Customer preview | Screen share or screenshots, manual | Feedback received |
| 10 | Revisions | `PROJECT_SCOPE_AND_REVISION_POLICY.md`, manual log | Customer says no more changes |
| 11 | Final approval | Customer's written yes, then Approve in the dashboard | Version approved |
| 12 | Export and deploy | Dashboard export; `PRODUCTION_DEPLOYMENT_CHECKLIST.md` | Live and checked |
| 13 | Handover | `AGENCY_DELIVERY_CHECKLIST.md` | Customer signs off; balance invoiced |
| 14 | Close | Mark delivered, backup, Archive | Records kept |

Only a person approves a website.
