# Trace one Records connection attempt

This local model follows a TCP SYN toward the private Records listener and
the listener's SYN-ACK back toward the client. It sends no network traffic.
Both sites start with empty DNS and ARP caches. The model assumes a reachable
off-subnet DNS resolver once the default gateway is available. The firewalls
have separate connection state.

## Run it

Download `packet-walk.mjs` and open a terminal in that directory with Node.js 22 or later.

```sh
node packet-walk.mjs campus-dc
node packet-walk.mjs branch-dc
node packet-walk.mjs campus-azure
node packet-walk.mjs branch-azure
```

Each baseline resolves the gateway MAC **before** the off-subnet DNS query.
The first frame carrying the service SYN reuses the gateway MAC, while the
enclosed IPv4 packet targets the Records listener. Follow the selected
forward route, the policy decision and the listener, then find the separate
return route and firewall state for the SYN-ACK. The printed hop lists are
the paths represented by this model.

`PASS` means the simulated SYN reached the listener and the SYN-ACK returned
to the client. A real acceptance check also completes the TCP handshake,
validates TLS and observes the expected HTTP response.

## Break it and fix it

Predict the first failed boundary and one observation that would confirm it.
For example, would the client transmit a DNS query if its ARP request to the
gateway got no reply?

```sh
node packet-walk.mjs campus-dc join-denied
node packet-walk.mjs campus-dc neighbor-missing
node packet-walk.mjs campus-dc dns-wrong
node packet-walk.mjs campus-azure specific-route-missing
node packet-walk.mjs branch-dc policy-deny
node packet-walk.mjs branch-dc listener-unavailable
node packet-walk.mjs branch-azure return-route-missing
node packet-walk.mjs branch-azure asymmetric-return
```

Each fault exits with status 1 and names the stopping point. The specific
route fault selects a less-specific entry. The last three faults distinguish
a silent listener, a missing route toward the client and a reply reaching a
firewall that lacks state for the flow. Remove the fault argument to confirm
the matching baseline.

## Match the output to evidence

On a real network, compare the client lease, a gateway ARP request and reply,
the resolver answer, the applicable forwarding entry in each direction and
the firewalls' connection records for the same endpoints and ports. Capture
the SYN and SYN-ACK near the listener and the client before deciding which
hop needs work. Validate the actual authorized HTTPS request separately.

See [RFC 826, packet generation](https://datatracker.ietf.org/doc/html/rfc826)
for a cold ARP cache, and [RFC 9293, section 3.5](https://datatracker.ietf.org/doc/html/rfc9293#section-3.5)
for the TCP handshake. The [Cisco Cloud Campus LAN Design Guide](https://www.cisco.com/c/en/us/solutions/collateral/enterprise/design-zone-campus/cloud-campus-lan-design-guide.html)
illustrates campus roles and topology. Use Cisco's current
[Cloud Management with IOS XE documentation](https://documentation.meraki.com/Switching/Cloud_Management_with_IOS_XE)
for Catalyst configuration modes and model support. Cisco documents the older
[Cloud Monitoring for Catalyst service retirement](https://documentation.meraki.com/Switching/Cloud_Monitoring_for_Catalyst)
separately.

## Teardown and cost

Remove the downloaded file if you no longer need it. The lab creates no
resources or charges and makes no changes outside its own process.
