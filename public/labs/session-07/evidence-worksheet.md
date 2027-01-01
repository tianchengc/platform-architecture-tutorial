# Alder Records control assessment worksheet

Alder Public Services is fictional. Treat this worksheet as an internal exercise.

## Requirement and proposed change

Supplier support can read approved diagnostics using a recorded, time-bound
production support role. Reading customer records is prohibited. A
representative export and restore must be usable within four business hours.
The supplier asks to keep its current entitlement for 14 additional days.

## Evidence to assess

| Observation | Scope and result |
| --- | --- |
| E01 | Staging on 10 July. Support operator could read approved diagnostic fields. A denied table read was observed. |
| E02 | Production on 10 July. Support role assignment lists access to the diagnostics workspace. Its expiry field is unset. |
| E03 | Supplier advertisement reports service uptime. It does not specify a tested recovery period or the tier Alder uses. |
| E04 | Development on 9 July. A representative export completed in 40 minutes. No re-import or authenticated read was attempted. |

## Your analysis

1. State which evidence supports which part of the requirement. Mark the
   missing environment, identity, outcome or time for each open claim.
2. Write a risk statement with condition, event and business consequence.
   Use a five-band example scale and give a reason before assigning
   likelihood and impact. These labels do not encode probabilities.
3. Recommend a small correction and retest. Specify the allowed and denied
   calls, the expected expiration event and the business restore check.
4. Draft an exception decision. Assign an authorised approver, a scope,
   compensating controls, expiry and a safe fallback if approval is possible.
   If it is not possible, say exactly what is missing.

<details>
<summary>Worked answer</summary>

| Observation | What it supports | What remains open |
| --- | --- | --- |
| E01 | The staging identity can read the approved fields and is denied a table read. | Repeat both checks with the named production support identity. |
| E02 | A production diagnostics assignment exists and its expiry field is unset. | Check effective field scope and demonstrate loss of access at expiry. |
| E03 | The supplier advertises service uptime. | Verify the actual tier and a timed, usable recovery on representative data. |
| E04 | A development export finished in 40 minutes. | Verify re-import, record reconciliation and an authorized read on the applicable tier. |

**Risk.** The production role has no recorded expiry. A supplier operator
could retain and use it after handoff, exposing restricted diagnostics and
triggering incident response. On an illustrative scale of 1 (very low)
through 5 (very high), rate likelihood 4 because the current evidence shows
no timed removal and impact 4 because disclosure could require investigation
and notification. These are ordinal judgments. With verified scoping and
automatic removal, reassess likelihood at 2 and retain impact 4 if access
still occurs.

**Retest.** The access owner configures expiry for the named identity on the
approved diagnostics workspace and verifies a successful diagnostic read, a
denied customer-record read and a denied fresh diagnostics request once the
assignment expires. The recovery owner times export through re-import,
reconciliation and an authorized business read against four business hours.

**Decision.** Hold the extension pending production access and timed recovery
evidence. If the delegated risk owner verifies that an exception is allowed,
approve only the named role, sanitized diagnostics and a 14-day expiry
recorded at the time of approval. Customer-record access stays prohibited.
On expiry the access owner removes the supplier role and uses the approved
internal support path. A renewal requires a fresh decision.

</details>
