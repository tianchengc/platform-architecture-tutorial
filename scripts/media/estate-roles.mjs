const stage = (label, detail) => ({ label, detail });
const frame = (cue, title, stages, active, evidence) => ({ cue, title, stages, active, evidence });

const campus = [
  stage('Wired laptop', '10.10.10.23/24'),
  stage('Access switch', 'Same Ethernet VLAN'),
  stage('Distribution gateway', '10.10.10.1 · first IP hop'),
];
const handoff = [
  stage('Campus core', 'Route toward the DC'),
  stage('DC firewall', 'Staff to Records TCP 443'),
  stage('Border leaf', 'External routing handoff'),
];
const fabric = [
  stage('Border leaf', 'Traffic enters the fabric'),
  stage('Selected spine', 'Transit between leaves'),
  stage('Workload leaf', 'Attaches the service segment'),
  stage('Records front end', '10.40.16.20:443'),
];
const connections = [
  stage('Staff laptop', '10.10.10.23'),
  stage('Records proxy', '10.40.16.20:443'),
  stage('Example backend', '10.40.17.41:8443'),
];

// Anchors are exact phrases in the existing caption chunks for this lesson.
const storyboard = {
  1: {
    type: 'mechanism',
    frames: [
      frame(null, 'Start at the attachment point', campus, 1,
        'The access switch learns 02:00:00:10:00:23 on the laptop port. Look for that source MAC in the staff VLAN.'),
      frame('off-subnet destination', 'The gateway receives the first frame', campus, 2,
        'For the SYN to 10.40.16.20, the laptop uses destination MAC 02:00:00:10:00:01 on this link. The gateway routes the IP packet onward.'),
    ],
  },
  2: {
    type: 'mechanism-detail',
    frames: [
      frame(null, 'Follow the core’s route to the DC', handoff, 0,
        'Look up 10.40.16.20 in the relevant routing table. The selected route and next hop tell you where to inspect next.'),
      frame('inspection point selected', 'Check the inspection boundary', handoff, 1,
        'Match the TCP 443 flow to an allow decision and the expected firewall connection state.'),
      frame('network to the fabric', 'Follow the selected fabric path', fabric, 1,
        'A spine carries traffic between the border and workload leaves. The selected uplink can depend on the flow.'),
      frame('path between the border and workload leaf', 'Find the service attachment', fabric, 2,
        'Use the workload leaf’s endpoint or forwarding entry to identify the service-facing connection.'),
    ],
  },
  3: {
    type: 'mechanism-detail',
    frames: [
      frame(null, 'A reverse proxy receives the first TCP leg', connections, 1,
        'Front-end capture shows the laptop connecting to 10.40.16.20:443. A TCP handshake proves listener reachability.'),
      frame('backend. A simpler load balancer', 'The backend leg has its own endpoints', connections, 2,
        'In this proxy example, an upstream socket connects from 10.40.16.21 to 10.40.17.41:8443. Confirm the load-balancing mode before comparing captures.'),
    ],
  },
  5: {
    type: 'example',
    frames: [
      frame(null, 'Trace the Records request at Alder', campus, 0,
        'TCP SYN from 10.10.10.23:49152 to 10.40.16.20:443. The client’s /24 mask makes the destination off-link.'),
      frame('distribution gateway at 10.10.10.1', 'Read both destinations on the first link', campus, 2,
        'Ethernet goes to the gateway MAC, 02:00:00:10:00:01. IPv4 still goes to the Records front end, 10.40.16.20.'),
      frame('firewall, enters a border leaf', 'Check policy at the DC handoff', handoff, 1,
        'The simulated rule permits staff traffic to the Records front end on TCP 443. A connection log shows whether this flow matched.'),
      frame('reject a connection', 'Verify what the service returns', connections, 1,
        'Check the listener, the TLS handshake and the expected HTTP response. A firewall allow decision covers only its own boundary.'),
    ],
  },
  6: {
    type: 'prompt',
    frames: [
      frame(null, 'Staff report a gateway error', connections, 1,
        'Observed here: a live TCP connection to the Records front end and a gateway error response.'),
      frame('Do you change the campus uplinks', 'Choose the next place to look', connections, 1,
        'Pick a boundary and name one observation that would support your next move. Pause and explain your choice.'),
    ],
  },
  7: {
    type: 'resolution',
    frames: [
      frame(null, 'Confirm the front-end result', connections, 1,
        'Match the client’s TLS and HTTP result against the proxy request log. Record the request ID and timestamp.'),
      frame('check the second leg', 'Find the upstream failure', connections, 2,
        'If the proxy reports a connect timeout, compare both sides of 10.40.16.21 → 10.40.17.41:8443 and verify the return route.'),
      frame('Take the front-end connection result', 'Correlate evidence from both legs', connections, 2,
        'Check the backend listener and the configured health probe’s port, path and success criteria. Correlate those results with the failed request.'),
    ],
  },
};

export function estateRolesFrames(scene, index) {
  const entry = storyboard[index];
  return entry?.type === scene.type ? entry.frames : [];
}
