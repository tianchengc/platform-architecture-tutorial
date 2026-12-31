# Azure Monitor alert-path replay

<!-- cspell:ignore Kusto countif todouble -->

Alder expects demand or a periodic probe from three branches using its Azure
Records API. The CSV represents what was available at one scheduled test
evaluation. The replay simulates query logic only. Alert firing and receiver
status are supplied separately as synthetic case evidence.

## Part 1 — determine what the rule saw

Use the interval beginning at 10:00 UTC and excluding 10:05 UTC. Group by
branch. Count 500–599 responses and divide by observed requests in that
branch. The rule condition is at least three such errors and at least 20
percent error rate. An expected branch with no events has no result for rate.

1. Mark each branch as condition met, condition below threshold with observed
   data, or missing data.
2. Run `node replay.mjs` from a folder containing the script and CSV.
3. Confirm the boundary excludes the 10:05 event. Add one valid North row in
   the interval and compare the result. Restore your original file afterward.

When moving this reasoning to Azure, start from the correct resource or
workspace, confirm the available schema and reuse the rule's actual time
window. This example assumes a synthetic table called `AlderRequests_CL`
already conforms to the four referenced fields. Your environment can differ.

```kusto
let start = datetime(2025-05-01T10:00:00Z);
let stop = datetime(2025-05-01T10:05:00Z);
AlderRequests_CL
| where TimeGenerated >= start and TimeGenerated < stop
| summarize Requests = count(), Errors = countif(StatusCode between (500 .. 599)) by Branch
| extend ErrorRate = todouble(Errors) / Requests
| where Errors >= 3 and ErrorRate >= 0.20
```

An omitted branch does not automatically create a row with zero observations.
A freshness exercise would compare expected branch keys against the observed
branch list and last event time. Querying later can return more records if
ingestion was delayed. Avoid changing alert rules until you reconcile this
with the actual evaluation.

## Part 2 — follow the fired alert

The case gives you an East alert instance for the test interval. No receiver
acknowledgement exists. List your three checks and the owner for each. Then
give a different diagnostic action for North.

## Worked evidence

- East has 3 out of 5 errors, so its rate is 60% and the condition is met.
- West has 0 out of 4 errors. Its condition is below threshold with data.
- North has no row in the interval. Verify source instrumentation or probe
  cadence, its data route, query scope and ingest age.
- The East 503 at 10:05 is outside the window. Adding a North 200 at
  `2025-05-01T10:03:00Z` gives North one request and zero errors, so it moves
  from missing data to below threshold with data. East and West stay unchanged.

| East check | Owner and expected evidence |
| --- | --- |
| Confirm the fired instance and its linked action group. | Monitoring owner records the fired rule, scope and evaluation time. |
| Check the selected route and any suppression rule. | Monitoring routing owner confirms whether East should notify the intended receiver during the interval. |
| Trace delivery through acknowledgment. | Receiver owner checks the delivery record. The on-call response owner confirms acknowledgment and access to the East runbook. |

The monitoring owner coordinates a controlled retest whenever routing, the
receiver credential or coverage schedule changes. For North, the instrumentation
owner checks probe freshness and data receipt before investigating notification.
