# Access Request Router (prototype)

**Live demo:** https://vvanessaww.github.io/access-request-router/

A prototype for cutting the IT time spent on software access requests and the time employees wait for them. Risk and audit needs are preserved: every decision is still made by a person.

## What it does
1. **Dynamic request form.** The fields change with the software picked. For example, AWS Prod access asks for the environment, access level, duration and pre-approval. Every request requires a needed-by date.
2. **Deterministic router.** Rules are checked in order, and the first match wins:

   | # | Rule | Routes to | Also consult |
   |---|---|---|---|
   | 1 | Admin access to a financial system | Finance (Controller) | Security |
   | 2 | Role-based prod/admin access | Security | System owner |
   | 3 | Usage-based | Finance (Budget owner) | — |
   | 4 | Org-wide | Finance (Procurement) | Engineering leadership |
   | 5 | Everything else | IT standard queue | — |

3. **Decision surface.** Each department sees its own queue. A request card shows why it was routed there, the key details, missing information and the days left before the needed-by date. Approve or Reject (rejecting requires a note) is logged with the department and time. Misrouted requests can be reassigned.

**Out of scope:** auto-approval, recommendations and a trace log. There isn't yet enough policy or approval history to support them.

## Run it
- Open `index.html` in a browser. There's no build step or server.
- Data is saved in browser storage. **Export CSV** downloads all requests and decisions.
- The Requester and Approver views are **mocks**; there's no login.
- The queue is seeded with the 20 requests from the sample dataset. They show "missing" flags because they were submitted on the old generic form.

## Tests
```
node --test test.cjs
```
The tests cover routing for all 20 sample rows, both acceptance criteria, decision logging, immutability and CSV escaping.

## Assumptions
- The department routing table is a working hypothesis. No approval policy or history was available.
- "Routed correctly" is measured as 1 − (reassigned ÷ routed).
- IT hours aren't measured in the prototype.
