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

E01 demonstrates two staging outcomes. E02 shows a production assignment,
but supplies no expiry and does not prove data isolation. E03 cannot
establish a recovery result. E04 only demonstrates one part of asset
portability. A production-scope access check with the intended account and
a representative timed re-import are still required.

A stale or overbroad supplier assignment could expose diagnostic contents
after contract handoff. Scope the role, remove restricted fields from its
sink and configure explicit expiry. Test one permitted diagnostic event,
one denied record access, a timed expiration and a complete recovery
exercise. Keep the approval request on hold if those conditions cannot be
verified within the delegated risk authority. An exception would limit
time and scope and require a named owner and a tested fallback.

</details>
