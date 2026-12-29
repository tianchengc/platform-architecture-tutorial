// The numbers address the original lesson diagram steps, which are in teaching order.
const diagramSteps = {
  '3.5.4': {
    1: [[/select a vlan|result|access device enforces/, 1], [/.+/, 0]],
    2: [[/return traffic|another independent firewall/, 3], [/stateful inspection|new flow/, 2], [/.+/, 1]],
    5: [[/routed firewall|tcp 443|firewall deny/, 2], [/.+/, 1]],
    6: [[/.+/, 3]],
    7: [[/stateful return|missing state|new and established/, 3]],
  },
  '3.5.7': {
    1: [[/.+/, 0]],
    2: [[/.+/, 1]],
    3: [[/.+/, 2]],
    4: [[/listener sends|syn-ack|separate route|pending tcp state/, 3], [/.+/, 2]],
    8: [[/return|syn-ack/, 3], [/.+/, 2]],
    10: [[/return after recovery/, 3], [/.+/, 2]],
  },
  '3.5.6': {
    1: [[/.+/, 2]],
    2: [[/.+/, 2]],
    4: [[/.+/, 2]],
    5: [[/.+/, 2]],
    6: [[/.+/, 2]],
  },
  '3.3.2': {
    1: [[/.+/, 2]],
    3: [[/.+/, 2]],
    4: [[/.+/, 2]],
    5: [[/.+/, 2]],
  },
  '6.1.4': {
    2: [[/.+/, 2]],
  },
};

export function priorityFocus(lessonId, sceneIndex, beatText) {
  const rules = diagramSteps[lessonId.replaceAll('-', '.')]?.[sceneIndex];
  if (!rules) return null;
  return rules.find(([phrase]) => phrase.test(beatText.toLowerCase()))?.[1] ?? null;
}

const stage = (label, detail) => ({ label, detail });
const frame = (cue, title, stages, active, evidence) => ({ cue, title, stages, active, evidence });

const tags = [
  stage('Deploy the resource', 'Stable name and approved owner, environment and cost-centre tags'),
  stage('Inspect billed usage', 'Resource ID · billed period · observed tags'),
  stage('Allocate shared spend', 'Document the split and keep unmatched costs visible'),
];
const tagChecks = [
  stage('Resource metadata', 'Check the tag on the actual resource and parent'),
  stage('Billing inheritance', 'Confirm support, settings and processing time'),
  stage('Usage export', 'Match the resource ID and compare line items'),
];

const switchRequirements = [
  stage('Identify the role', 'Branch access and data-centre leaf need different features'),
  stage('Verify the features', 'PoE and admission at access · fabric scale and throughput at leaf'),
  stage('Prove recovery', 'Test the exact device, software, optics and operating mode'),
];
const configurationSource = (label, authority) => [
  stage('Identify the mode', 'Check supported model, software and licensing'),
  stage(label, authority),
  stage('Verify change and recovery', 'Observe which tools remain available if cloud management is unreachable'),
];
const cloudSource = configurationSource('Cloud configuration', 'Dashboard is the authoritative configuration source');
const deviceSource = configurationSource('Device configuration', 'Switch configuration remains authoritative');

const load = [
  stage('Normal line rate', '8 × 10 Gbps access · 2 × 25 Gbps uplinks'),
  stage('Loss of one uplink', 'Available uplink line rate falls from 50 to 25 Gbps'),
  stage('Compare measured demand', '30 Gbps offered load · up to 5 Gbps above surviving rate'),
];
const degraded = [
  stage('Replay the condition', 'Controlled loss of one uplink during representative demand'),
  stage('Check service evidence', 'Surviving-link queues, actual path and HTTPS response'),
  stage('Decide the next wave', 'Meet the measured threshold before expanding'),
];

const vpn = [
  stage('Remote client or site', 'Protected traffic enters the tunnel'),
  stage('VPN terminator', 'Decrypts at a firewall or dedicated gateway'),
  stage('Inside destination', 'Apply post-tunnel routing, zone policy and service authorization'),
];
const requestChecks = [
  stage('Name lookup', 'Expected private address for Records'),
  stage('Proxy listener', 'TCP, TLS and application response from the client'),
  stage('Backend service', 'Probe state, upstream response and application entitlement'),
];
const privateReachability = [
  stage('Resolve the endpoint', 'Check the intended DNS view from the actual source'),
  stage('Take the private path', 'Prove the approved route, identity and permissions'),
  stage('Test public exposure', 'Check public settings and run a separate denial test'),
];
const controlledEgress = [
  stage('Workload source', 'Use the actual app identity and network segment'),
  stage('Egress enforcement', 'Match routing, destination and default policy'),
  stage('Test destinations', 'Allowed mirror and blocked synthetic target'),
];

const baselineCost = [
  stage('Baseline observed', '$5,400 ÷ 180,000 = $0.0300 per completion'),
  stage('Candidate observed', '$4,700 ÷ 200,000 = $0.0235 per completion'),
  stage('Same-volume forecast', '$5,600 − $4,700 = $900 per month'),
];
const costDecision = [
  stage('Allocate the egress', '$4,700 + $300 = $5,000 monthly'),
  stage('Recalculate the case', '$0.0250 per completion · $600 savings per month'),
  stage('Apply the guardrail', 'Observed p95 560 ms exceeds the 500 ms ceiling'),
];

const storyboards = {
  '4.1.3': {
    1: { type: 'mechanism', frames: [
      frame(null, 'Apply metadata in the deployment template', tags, 0,
        'Use a consistent owner, environment and cost-centre vocabulary. Naming rules depend on the resource type.'),
      frame('Finance samples actual cost lines', 'Prove that billing can use the metadata', tags, 1,
        'Compare a known resource with its billed usage lines. Check actual identifiers, usage dates and available tag fields.'),
      frame('uses an agreed split', 'Apply the documented allocation rule', tags, 2,
        'A shared gateway can support several workloads. Record the allocation basis and report unallocated usage explicitly.'),
    ] },
    3: { type: 'example', frames: [
      frame(null, 'Check existing resources as well as new requests', tags, 0,
        'A rule that rejects a new invalid value can coexist with old values. Sample provisioned resources and remediate the observed drift.'),
    ] },
    4: { type: 'prompt', frames: [
      frame(null, 'The group has a tag and the bill is still unallocated', tagChecks, 2,
        'Choose the first artifact you would compare with an unallocated cost line.'),
    ] },
    5: { type: 'resolution', frames: [
      frame(null, 'Trace the unallocated line backward', tagChecks, 1,
        'Confirm whether billing inheritance is enabled and applicable. Check the resource ID, date and tag in a representative usage export.'),
      frame('Treat it as exposed', 'Keep credentials out of metadata', tagChecks, 0,
        'Follow credential exposure procedures and replace the tag with harmless metadata. Billing data can contain copied tag values.'),
    ] },
  },
  '3.5.2': {
    1: { type: 'mechanism', frames: [
      frame(null, 'Choose by forwarding role and operating model', switchRequirements, 0,
        'Start with what the switch must forward, enforce and power. Then name the people and tooling responsible for changes.'),
      frame('A data centre leaf', 'Build a role-specific acceptance checklist', switchRequirements, 1,
        'Measure the required throughput and overlay capabilities at the fabric leaf. Test endpoint power and admission on campus access.'),
    ] },
    2: { type: 'mechanism-detail', frames: [
      frame(null, 'Identify the switch’s management mode', deviceSource, 0,
        'A product family gives you a starting point. Confirm the supported configuration source for the exact switch and release.'),
      frame('With configuration source Cloud', 'Cloud is the configuration source', cloudSource, 1,
        'Use the dashboard’s supported workflow to apply and verify the configuration. Rehearse how the operator recovers a failed change.'),
      frame('With configuration source Device', 'The device is the configuration source', deviceSource, 1,
        'Verify which dashboard visibility and troubleshooting features the supported device configuration mode provides.'),
    ] },
    3: { type: 'mechanism-detail', frames: [
      frame(null, 'Check lifecycle and recovery for the exact release', switchRequirements, 2,
        'Cisco lists March 31, 2026 as the end of standalone Cloud Monitoring for Catalyst. Verify current migration and model requirements.'),
      frame('During a management outage', 'Exercise the management outage by function', switchRequirements, 2,
        'Record existing forwarding, new endpoint admission, emergency changes, replacement and alerting as separate outcomes.'),
    ] },
  },
  '3.5.4': {
    3: { type: 'mechanism-detail', frames: [
      frame(null, 'VPN termination leaves a separate authorization decision', vpn, 1,
        'Follow the routed path after decryption. Verify the destination policy and the service’s own access decision.'),
    ] },
  },
  '3.3.3': {
    1: { type: 'mechanism', frames: [
      frame(null, 'Start with the client’s configured resolver', requestChecks, 0,
        'Record the name, resolver and returned address from the network that sees the failure.'),
      frame('route and policy to the front end', 'Verify the route and listener', requestChecks, 1,
        'Correlate the application request with route, firewall, TCP and TLS observations for the same source and time.'),
      frame('Tie identity and device evidence', 'Verify backend delivery and authorization', requestChecks, 2,
        'Use probe state, application policy and a correlated request. Each observation explains a different part of the handoff.'),
    ] },
    3: { type: 'example', frames: [
      frame(null, 'A correct DNS answer identifies the next target', requestChecks, 0,
        'The resolver returns 10.42.16.20 for records.alder.example. Now verify the application response through that listener.'),
      frame('backend health checks fail', 'Locate the failure beyond the looked-up address', requestChecks, 2,
        'Compare backend availability with application authorization. The same valid name resolution can precede either outcome.'),
    ] },
    4: { type: 'prompt', frames: [
      frame(null, 'DNS and TCP pass, the proxy returns 503', requestChecks, 1,
        'A synthetic request reaches the proxy. Name the next artifact that can explain the reported failure.'),
    ] },
  },
  '3.5.9': {
    5: { type: 'example', frames: [
      frame(null, 'Compare access and uplink line rates', load, 0,
        '80 ÷ 50 = 1.6:1 nominal oversubscription when both 25 Gbps uplinks contribute effectively.'),
      frame('With one uplink down', 'Recalculate the surviving capacity', load, 1,
        '80 ÷ 25 = 3.2:1 line-rate ratio after loss of one uplink.'),
      frame('A measured busy period', 'Compare the remaining link with offered load', load, 2,
        '30 Gbps of offered traffic can overwhelm 25 Gbps. Confirm how flows are placed and inspect queues and client latency.'),
    ] },
    6: { type: 'prompt', frames: [
      frame(null, 'Average utilization hid the degraded-load case', degraded, 0,
        'Some requests time out during backup bursts. Choose the next observation and decide whether the rollout should advance.'),
    ] },
    7: { type: 'resolution', frames: [
      frame(null, 'Use queue evidence and user outcomes together', degraded, 1,
        'Compare short-interval traffic and drops on the link actually carrying the flow with a client HTTPS probe during the same interval.'),
      frame('Revise capacity', 'Retest before reopening the rollout gate', degraded, 2,
        'Select an intervention and repeat the degraded-load test against the same service acceptance target.'),
    ] },
  },
  '6.1.4': {
    1: { type: 'mechanism', frames: [
      frame(null, 'Trace each path to a named enforcement point', privateReachability, 0,
        'Draw the ingress, workload-to-workload and egress flows. Identify the source and intended destination for each test.'),
      frame('public setting and split DNS', 'Verify private and public access separately', privateReachability, 2,
        'Private resolution and a working private endpoint cover one path. Check the service’s public access configuration and probe separately.'),
      frame('egress through the intended path', 'Prove where the workload can send traffic', controlledEgress, 1,
        'Check the intended route and use paired allowed and denied probes from the same representative segment.'),
    ] },
    4: { type: 'example', frames: [
      frame(null, 'Exercise the allowed app path and the denied direct path', privateReachability, 1,
        'Alder’s app can reach the data service privately. Test separately from the app and the client segment.'),
      frame('A limited egress rule set', 'Pair a known allowed destination with a negative test', controlledEgress, 2,
        'Correlate a successful update-mirror probe and a denied synthetic destination with the applicable path and enforcement evidence.'),
    ] },
    5: { type: 'prompt', frames: [
      frame(null, 'The public endpoint still answers', privateReachability, 2,
        'Which observation shows whether a public access setting or the service’s identity policy explains the result?'),
    ] },
    6: { type: 'resolution', frames: [
      frame(null, 'Verify allowed private access and the intended public denial', privateReachability, 2,
        'Test from representative networks and record the control responsible for each outcome.'),
      frame('Blocking internet traffic breaks', 'Identify the blocked dependency before changing policy', controlledEgress, 2,
        'Verify the destination and method. Compare an approved internal mirror with a scoped exception that has an owner and expiry.'),
    ] },
  },
  '11.3.3': {
    4: { type: 'example', frames: [
      frame(null, 'Keep each cost window with its own completions', baselineCost, 0,
        'Use attributable monthly costs divided by unique successful cases in the same month.'),
      frame('Candidate: $3,100 fixed', 'Calculate the candidate’s observed unit cost', baselineCost, 1,
        'The observed unit cost falls about 21.7%. The monthly case volume also changed.'),
      frame('At a common 200,000-case volume', 'Normalize volume and price the change', baselineCost, 2,
        'At $900 modeled monthly savings, $1,800 rollout costs imply two months of simple payback if the forecast holds.'),
    ] },
    6: { type: 'resolution', frames: [
      frame(null, 'Reconcile cost and hold at the failed guardrail', costDecision, 2,
        'Including egress leaves $600 in monthly modeled savings and three months of simple payback. The candidate still misses the latency target.'),
    ] },
  },
};

export function priorityStoryboard(lessonId, scene, index) {
  const entry = storyboards[lessonId.replaceAll('-', '.')]?.[index];
  return entry?.type === scene.type ? entry.frames : [];
}
