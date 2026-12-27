# Requirements status

Checked against the client brief, the kickoff call and the 17 module specification.

## Client brief and kickoff

| Requirement | State | Notes |
|---|---|---|
| Reach the customer within 30 minutes | Partial | Webhook and polling open the case. SMS and WhatsApp are built but not tried on a live account |
| Chat in the customer's language | Done | English, Hinglish, Hindi, Tamil |
| New slot, corrected address, prepaid | Done | Confirmed before writing |
| Write the outcome to the TMS | Done | Idempotent with reconciliation |
| Desk sees everything and takes over | Done | Board, history, takeover, actions, owner |
| No double booking | Done | Failure tests for lost response, error and rate limit |
| No phone numbers or addresses in AI logs | Partial | Redacted and address chats never sent. Names can remain |
| STOP means never again | Done | |
| No refunds, discounts or free delivery | Done | Brand wording is checked too |
| Re-attempt today to 3 days, no Sunday | Done | |
| One reminder, then the desk | Done | |
| How many were rescued | Partial | Counted on TMS delivery, which the sandbox never reports |
| Cost per rescued shipment | Done | Model reads and messages at configured prices |

## Modules

| # | Module | State | Missing |
|---|---|---|---|
| 1 | Foundation and deployment | Partial | Deployment files exist. Nothing is hosted |
| 2 | Authentication and roles | Done | |
| 3 | Database | Done | |
| 4 | TMS adapter | Done | |
| 5 | Ingestion | Done | |
| 6 | Case management | Done | |
| 7 | Scheduler | Done | |
| 8 | Intent reading | Done | |
| 9 | Languages | Partial | Needs native speaker review |
| 10 | Policy engine | Done | |
| 11 | Write back | Done | |
| 12 | Customer chat | Done | |
| 13 | Operations console | Done | Refreshes by polling |
| 14 | Safety and audit | Partial | History does not keep what a model proposed |
| 15 | Analytics and cost | Done | |
| 16 | Evaluation harness | Done | |
| 17 | Brand settings | Done | |
| Bonus | Voice calls | Partial | One spoken reminder. No two way voice conversation, not tried live |

Test results are in [TESTING.md](TESTING.md).
