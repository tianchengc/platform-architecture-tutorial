# A 30-day architecture practice plan

Alder needs its architect to trace staff access to the Records API and explain
a safe next step when one branch cannot connect. Your other near-term projects
include allocating gateway spending and documenting the service handover.
All numbers and workloads are synthetic.

## Establish the baseline

Score the worked attempt against each criterion with **pass**, **partial**,
or **missing**. Record the observation that warrants the score.

| Criterion | Worked attempt |
| --- | --- |
| Show intended user, resolver and endpoint path | Correctly draws both branches and the private IP. |
| Collect failing and known-good observations | Uses a healthy data-centre test only. |
| Separate transport and service authorization | Mentions both but tests neither from the affected caller. |
| Define next check and accountable owner | Asks the entire network team to investigate. |

Write the most consequential gap. Suggest a check and say which role owns
the affected stage. If you supplied a different task, adapt the table and
explain why that task matters.

## Draft the plan

1. **Week 1.** Compare name resolution from a failing and expected healthy
   branch using controlled observations. Prepare a diagram with timestamps,
   source and expected result. Book a short review.
2. **Week 2.** Review a real or approved simulated mistake with the reviewer
   and correct the reasoning or evidence. Do not publish confidential details.
3. **Week 3.** Transfer to a scenario with healthy DNS and transport, but an
   application access denial. Record which evidence changes your next action.
4. **Week 4.** Repeat the rubric and record the scope of the result. Choose
   the next gap, ask for a different challenge, or close this one after the
   criterion is demonstrated.

If the target role instead needs cost decisions, create a synthetic shared
cost allocation and explain unit cost. If it needs handover improvement,
rehearse a monitored user journey and confirm the responder and restoration
authority. Keep one practical artifact and one repeatable observation for
each role outcome.

## Choose credential study if it serves the plan

| Requirement | Relevant study | Practical proof |
| --- | --- | --- |
| Azure platform design | Microsoft Azure administration and architecture pathway | A safe rollout design, tested path and scoped failure decision |
| Technology spending and value | FinOps Certified Practitioner | Reconciled allocation and a unit cost compared with service outcomes |
| Service ownership and improvement | ITIL Foundation (Version 5) | A handover and incident rehearsal with feedback and agreed next action |

Check the official issuer links on the lesson page before relying on exam
details, renewal requirements, pathway or pricing. Record the reason and
review date for a decision to defer, as well as a decision to pursue a
credential.
