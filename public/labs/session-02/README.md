# Azure landing zone handoff lab

This lab models one synthetic production subscription for Alder Public Services.
Run it with local Node.js. It uses local JSON and never calls Azure.

1. Place request.json and landing-zone.mjs in a temporary directory.
2. Run `node landing-zone.mjs request.json`.
3. Find the two independent checks for deployment identity and policy. Both pass in the baseline.
4. Set candidate.publicIngress to true. Rerun. The role still authorizes the write. The resource properties fail policy and block handoff.
5. Restore candidate.publicIngress to false. Set probes.resolvedAddress to 203.0.113.20. Rerun. The permitted route and firewall probe do not fix the name lookup.
6. Restore the private address 10.42.16.20 and rerun. Verify that all checks pass and replay reuses the result.

Try moving scope to /alder/sandbox/records-prod. Predict which boundaries fail.
After restoring it, try changing deploymentPrincipal to records-auditor, which has only the simulated read action. Restore records-deployer and try setting probes.diagnosticEventReceived to false. The sample event is required for handoff even when the configuration passes.

The scope strings and actions are examples, rather than Azure resource IDs or real role definitions. The range check compares against the exercise's single pre-reserved range. The probe flags represent observations from a hypothetical deployment.

The replay is limited to a single process. Production vending must persist request IDs, check existing state, and verify Azure results before retrying or handing off.

Cost is zero from this lab. It creates no cloud resources. A real firewall, gateway, diagnostics destination, or backup vault can incur charges.
Delete your temporary directory or discard your edits when finished.
