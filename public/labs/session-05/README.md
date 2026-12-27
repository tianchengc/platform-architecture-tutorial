# Trace one Records request

This lab simulates observable boundaries in an IPv4 enterprise network. It sends no network traffic and configures no devices. Its simplified routing table demonstrates longest-prefix matching. It uses a synthetic closed-mode access port and firewalls that do not share state. Typical production devices expose more detail and may use different access policies or state-sharing designs.

## Run it

Download `packet-walk.mjs` and open a terminal in that directory with Node.js 22 or later.

```sh
node packet-walk.mjs campus-dc
node packet-walk.mjs branch-dc
node packet-walk.mjs campus-azure
node packet-walk.mjs branch-azure
```

Every baseline run should print an access decision, lease, DNS answer, gateway neighbor, first frame, matched route, forward path, stateful policy decision and return path. Each ends in `PASS`. Compare how the branch-to-data-centre route terminates its overlay at the data centre edge, while the example branch-to-Azure route terminates its site-to-site tunnel at Azure VPN Gateway.

## Break it and fix it

Before each run, predict the first failed boundary and one observation that would confirm it on a real estate.

```sh
node packet-walk.mjs campus-dc join-denied
node packet-walk.mjs campus-dc dns-wrong
node packet-walk.mjs campus-dc neighbor-missing
node packet-walk.mjs campus-azure specific-route-missing
node packet-walk.mjs branch-dc policy-deny
node packet-walk.mjs branch-azure asymmetric-return
```

Each fault exits with status 1 and names the failed boundary. The route fault selects a broader route. In the return fault, the outbound firewall accepts the request but the reply reaches a device without matching connection state. Confirm the baseline by rerunning the same scenario without the fault argument.

## Teardown and cost

Remove the downloaded file if you no longer need it. The lab creates no resources or charges and makes no changes outside its own process.
