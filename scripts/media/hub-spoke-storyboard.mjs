const stage = (label, detail) => ({ label, detail });
const frame = (cue, title, stages, active, evidence) => ({ cue, title, stages, active, evidence });

const lookup = [
  stage('Campus client', '10.42.1.18 asks for Records'),
  stage('Private DNS path', 'Campus resolver follows the private view'),
  stage('DNS response', 'records.alder.example → 10.42.16.20'),
];
const request = [
  stage('Campus client', '10.42.1.18 sends TCP SYN'),
  stage('Hub gateway', 'Route for 10.42.16.0/24'),
  stage('Hub firewall', 'Inspect permitted HTTPS'),
  stage('Production listener', '10.42.16.20:443'),
];
const reply = [
  stage('Production listener', 'SYN-ACK if TCP accepts the SYN'),
  stage('Hub firewall', 'Same inspection path'),
  stage('Hub gateway', 'Private connection to campus'),
  stage('Campus client', '10.42.1.18 receives reply'),
];
const isolation = [
  stage('Test spoke', '10.42.17.0/24'),
  stage('Hub peering', 'Check routes and firewall policy'),
  stage('Production access test', 'Unauthorized TCP 443 should fail'),
];
const checks = [
  stage('Production listener', 'Did its capture see SYN or SYN-ACK?'),
  stage('Application subnet', 'Selected return route to 10.42.1.18'),
  stage('Hub firewall', 'Match flow evidence for the reply'),
];

// Match the existing narration, keeping DNS and both directions of HTTPS distinct.
const storyboard = {
  0: {
    type: 'intro',
    frames: [
      frame(null, 'Read the hybrid path by ownership', request, 1,
        'Campus initiates the request, the platform team owns hub connectivity and inspection, and Records owns the production listener.'),
    ],
  },
  1: {
    type: 'mechanism',
    frames: [
      frame(null, 'Resolve the name before connecting', lookup, 1,
        'From the campus client, query records.alder.example using its normal resolver and record the private A record. DNS and HTTPS are separate exchanges.'),
      frame('a route on the hub gateway subnet', 'Trace the request through inspection', request, 1,
        'On GatewaySubnet, verify that the route for 10.42.16.0/24 selects the hub firewall. Correlate an HTTPS test with its rule result.'),
      frame('The application subnet sends', 'Trace the reply toward the client', reply, 1,
        'Check the selected route from the application subnet to 10.42.1.18. Confirm it reaches the same inspection point on the return leg.'),
      frame('Verify effective routes', 'Check the selected return route', reply, 2,
        'Compare the chosen route to the intended route for the campus IP. A more-specific learned prefix can win over a broader custom route.'),
    ],
  },
  2: {
    type: 'mechanism',
    frames: [
      frame(null, 'Verify connectivity and policy separately', request, 2,
        'Peering and gateway transit provide connectivity. Check the firewall rule for source 10.42.1.18, destination 10.42.16.20 and TCP 443.'),
      frame('A management group places subscriptions', 'Name the control and forwarding owners', request, 1,
        'Management groups organize inherited governance. The platform hub’s routes, gateway and firewall determine the packet path in this design.'),
    ],
  },
  4: {
    type: 'example',
    frames: [
      frame(null, 'Verify isolation between the spokes', isolation, 0,
        'Production uses 10.42.16.0/24. Test uses 10.42.17.0/24. From Test, verify the approved denial to 10.42.16.20:443.'),
      frame('records.alder.example to 10.42.16.20', 'Prove the approved campus path', request, 3,
        'Query the name, then use HTTPS with the hostname to verify TLS and the expected application response from the same campus client.'),
      frame('The platform owner monitors the gateway', 'Correlate hub and workload evidence', request, 2,
        'Match the source, destination and timestamp across the campus test, hub firewall logs and the Records listener evidence.'),
    ],
  },
  5: {
    type: 'prompt',
    frames: [
      frame(null, 'The name resolves but HTTPS stalls', request, 2,
        'Observed: DNS returned 10.42.16.20 and the hub firewall allowed the attempted connection. The client received no reply.'),
      frame('Which three observations distinguish', 'Choose three observations', request, 2,
        'Pick evidence that separates a listener failure from a return-path problem. Pause and say which owner can collect each observation.'),
    ],
  },
  6: {
    type: 'resolution',
    frames: [
      frame(null, 'Start with the listener’s observation', checks, 0,
        'Compare the connection record or capture on the service side. Did the SYN arrive? If it did, check whether the listener sent a SYN-ACK.'),
      frame('the effective return route', 'Verify the selected route to campus', reply, 1,
        'If the listener sent SYN-ACK, inspect its selected next hop for 10.42.1.18. Then follow that reply toward the hub firewall.'),
      frame("firewall's flow state", 'Compare evidence for the same connection', checks, 2,
        'Match endpoint addresses, ports and timestamps across the captures and firewall flow evidence. The first missing event narrows the investigation.'),
      frame('Verify the listener and return path', 'Retest at the application boundary', request, 3,
        'Confirm both handshake directions, then repeat the HTTPS request and check its expected response. Preserve the working DNS configuration.'),
    ],
  },
};

export function hubSpokeFrames(scene, index) {
  const entry = storyboard[index];
  return entry?.type === scene.type ? entry.frames : [];
}
