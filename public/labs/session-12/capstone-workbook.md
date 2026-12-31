# Alder Records release capstone

You have 30 minutes to give the release panel a one-page design and decision.
All services, workloads, measurements and proposed controls are synthetic.

## Scenario and acceptance criteria

Alder is moving staff record lookup to a private regional application endpoint.
A branch pilot uses two controlled resolvers. All other users still use the
existing endpoint. Only authorized staff can open their branch’s records.
Operations needs a page when the pilot starts failing. Fresh writes must remain
available during recovery.

- From a representative authorized pilot user, resolve the expected endpoint
  and complete lookup in at most 2 seconds under the stated synthetic load.
- A staff user from another branch must receive a denial for the test record.
- Demonstrate responders receiving a test page from the monitored pilot.
- Serving the old endpoint after new writes requires confirmed routing,
  write handling and data reconciliation. Restore rehearsal target is one hour,
  with at most five minutes of acknowledged data loss.
- Restricted operational records must stay within approved systems and scopes.

During deployment, nine out of ten branch A lookups meet the threshold. One
times out. Branch B and the direct regional health test pass. One branch A
resolver returns the older endpoint to a fresh lab client. A test page has been
generated, but the receiver has not acknowledged it. The application may add
writes during the next wave.

## Timed worksheet

| Elapsed | Produce |
| --- | --- |
| 0–5 min | State four acceptance criteria and one open assumption. |
| 5–12 min | Draw branches, resolvers, endpoint, record store, identity and alert path. Mark trust crossings and owners. |
| 12–20 min | Compare a bounded pilot with one scheduled switch. Decide what to pause, how to test and who decides. |
| 20–25 min | Specify safe recovery for both possible write states, and define a verified operational handoff. |
| 25–30 min | Tell one short architecture story, classify your conclusions and list specific repair actions. |

## Review by category

Record the weakest item under each category. Add one follow-up action, a person
or role who owns it, and the evidence that will show it is resolved.

- **Learning and evidence (10.1.1–10.1.5).** Which uncertainty matters? How could
  a smaller experiment fail? What did it teach? What limits adoption? What can
  a colleague reproduce?
- **Hands-on and AI judgement (10.2.1–10.2.4).** What does the local guard
  demonstrate? What does the model do? What operations or data are excluded?
  What would justify reconsidering a rejected option?
- **Architecture stories (11.1.1–11.1.6).** State the delivery lifecycle,
  unfamiliar build obstacle, conflicting priorities, control gap, incident
  finding and a curiosity-driven decision with measured outcomes.

## Worked decision

Open this section after drafting your own decision.

Compare your sketch with the topology under **Reveal a worked lab walkthrough**
in [Session 12](https://tianchengc.github.io/platform-architecture-tutorial/sessions/12/#lab).

Hold wave 2. Validate the same name from both branch A resolvers and a healthy
branch, identifying which resolver supplies each answer. Verify identical
application scope and expected identity while testing the intended endpoint.
If the stale response is repeatable, correct only the implicated forwarding
scope, examine client caching, then repeat the customer check. Obtain a separate
confirmed negative access test and responder acknowledgement.

Continue bounded deployment after all gates pass. One scheduled switch avoids
overlap but concentrates outage risk and needs a stronger rehearsal. If both
paths coexist, plan dependencies and avoid simultaneous unsynchronized writes.
With writes still disabled, a previously tested route reversal can be viable.
With new writes, stop further effects and verify data availability and
reconciliation with the authorized recovery owner before routing traffic back.
Test the time and loss targets rather than assuming they follow from routing.

Give operations a release record, expected request and denial,
known-good resolver and alert paths, acknowledged page, required access, recovery
operator and owner of each unverified claim. A read-only assistant may summarize
redacted pilot evidence. An independent reviewer should inspect originals and
use ordinary authorized change procedures.

## Optional local intent check

In an empty directory containing only the provided Terraform file, run:

```sh
terraform init
terraform plan
terraform plan -var=public_ingress=true
```

The normal plan models private ingress intent. The second plan should fail
the resource precondition. This example has no external providers. The test
cannot prove a deployed Azure access control or a live traffic path. No apply
is needed.
