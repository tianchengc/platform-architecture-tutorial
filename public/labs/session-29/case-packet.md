# Alder Record Lookup migration case

All names, measurements, and evidence in this exercise are synthetic. Work from a local copy.

## What the steering group asked for

Product wants East branch staff to use the new Record Lookup by the end of week three. There is no fixed deadline for making the new records store authoritative. The source platform currently records updates, serves branch reads, and provides a nightly export and a month-end reconciliation job. Operations can run both stacks for two additional weeks with existing staffing. A longer overlap needs a funding decision. The service owner has agreed a 30-minute restoration target for the read-only pilot. This target does not authorize losing or diverging writes.

The production data owner requires records data to remain on approved private paths. The architecture board cannot waive that boundary for this rollout. Branch identity and application authorization must both work. Assume evidence must include one unauthorized-identity denial and one denied public path for the scoped production endpoint. Verify availability from approved branch networks. Keep current access, retention, and handling commitments unless the appropriate owner formally changes them.

The existing approved helper can supply a read-only staging replica using synthetic records. Its production support has not been assessed. The supplier offers a managed public bridge by week three, or a supported private adapter in week five, subject to package delivery and a joint rehearsal. The supplier claims a simple redirect would reverse any cutover. Operations points out that DNS caching may delay routing changes and confirmed target writes may still be missing from the source.

## The evidence bundle

| ID | Observed evidence | What remains open |
| --- | --- | --- |
| E1 | Two synthetic East staging runs each completed 20 authenticated reads against the read-only target. Expected private address and response matched. | Production scope, West access, load, and writer readiness. |
| E2 | A deliberately unauthorized test identity was denied in staging. The public path was denied by the scoped staging test. | Enforce and repeat on the actual production boundary. |
| E3 | Simulated DNS return took eight minutes from East in one read-only rehearsal with source available. | Cache diversity, timing from West, target writes, and sustained operation. |
| E4 | Job inventory identifies a nightly export. The month-end job appears in the runbook but its new-source replay remains open. | Unobserved consumers, operational acceptance, and source retirement. |
| E5 | Supplier guidance confirms public bridge availability in week three and a private package target in week five. No private package rehearsal has occurred. | Confirm supported versions, scope, delivery, and support ownership. |
| E6 | The local staging sandbox contains only tagged generated records and applies a scheduled purge. The standard default is 24 hours. Access is restricted to the exercise team. | A 48-hour exception needs designated approval, a tighter scope and measured deletion. |

## Requests for decision

- Product wants a week-three milestone. Clarify whether showing a representative synthetic East flow meets that need. The authorised production decision comes later.
- Supplier asks to route live records over its public bridge until week five. Compare that with supported private options and holding production on the source.
- QA requests up to 48 hours retention on one generated-data staging sandbox to repeat an overnight acceptance drill. The platform standard owner has delegated authority for this limited staging retention exception up to 48 hours. Give it an exact expiry measured from approval, an accountable owner, and a deletion check.
- Operations asks the migration team to identify who owns approved routing, the write freeze, reconciliation, data recovery, rollback and decommission verification before arranging a cutover.

## Submission structure

1. One-page proposed architecture decision record with options, hard constraints, a scoped recommendation, acceptance authority and a review trigger.
2. One-page technical standard with population, requirement ID, pass/fail evidence, ownership, review date and exception route.
3. Reference architecture diagram with current source, intended private target, identity decisions, telemetry scope, ownership and alternate recovery route. Label current and proposed flows.
4. Transition table with read-only and write steps distinguished. Include restore evidence, source retirement checks and accountable decision roles.
5. Two written exception decisions and a supplier review note. Give test inputs, deliverables, owners, due dates and the fallback if private readiness is unproven.

After drafting, compare the topology, acceptance checks and transition
states under **Reveal a worked lab walkthrough** in
[Session 29](https://tianchengc.github.io/platform-architecture-tutorial/sessions/29/#lab).
