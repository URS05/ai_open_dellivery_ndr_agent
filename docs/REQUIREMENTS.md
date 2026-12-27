# Requirements status

Checked against the client brief, the kickoff call and the 17 module specification.

## Client brief and kickoff

| Requirement | State | Notes |
|---|---|---|
| Reach the customer within 30 minutes | Partial | The worker polls and measures it. No real channel delivers the message |
| Chat in the customer's language | Done | English, Hinglish, Hindi, Tamil, with a language menu |
| New slot, corrected address, prepaid | Done | Confirmed by the customer before writing |
| Write the outcome to the TMS | Done | Idempotent with reconciliation |
| Desk sees everything and takes over | Done | Board, history, takeover, close |
| No double booking | Done | Failure tests for lost response, error and rate limit |
| No phone numbers or addresses in AI logs | Partial | Redacted and address chats never sent. Names can remain |
| STOP means never again | Done | |
| No refunds, discounts or free delivery | Done | |
| Re-attempt today to 3 days, no Sunday | Done | |
| One reminder, then the desk | Done | |
| How many were rescued | Partial | Counted on TMS delivery, which the sandbox never reports |
| Cost per rescued shipment | Partial | Model calls times a configured price. No messaging or voice cost |

## Modules

| # | Module | State | Missing |
|---|---|---|---|
| 1 | Foundation and deployment | Partial | No hosted deployment, no type checker |
| 2 | Authentication and roles | Partial | One shared desk token. No users, roles or rate limit |
| 3 | Database | Done | |
| 4 | TMS adapter | Partial | Rate limit is per process |
| 5 | Ingestion | Partial | Polling only. No webhook receiver or page checkpoint |
| 6 | Case management | Partial | No assignment to a person |
| 7 | Scheduler | Done | |
| 8 | Intent reading | Done | Rules first, model fallback |
| 9 | Languages | Partial | Needs native speaker review |
| 10 | Policy engine | Done | |
| 11 | Write back | Done | |
| 12 | Customer chat | Done | |
| 13 | Operations console | Partial | No assignee, no operator run of a TMS action, polling not streaming |
| 14 | Safety and audit | Partial | History has no person or model proposal. No retention rule |
| 15 | Analytics and cost | Partial | No trends or date range |
| 16 | Evaluation harness | Done | |
| 17 | Brand settings | Partial | Languages and actions. No tone or templates |
| Bonus | Voice calls | Not started | |

## Verification still owed

- Load and A/B testing
- Manual keyboard and screen reader checks
- Confirmation of the evaluator contract against the original task statement
