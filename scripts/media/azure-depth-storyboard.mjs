const stage = (label, detail) => ({ label, detail });
const frame = (cue, title, stages, active, evidence) => ({ cue, title, stages, active, evidence });
const chapter = (type, ...frames) => ({ type, frames });

const archive = [
  stage('Archived block blob', 'Select the representative document'),
  stage('Rehydrate online', 'Record tier, priority and elapsed time'),
  stage('Read and verify', 'Open the document and validate the content'),
];
const restore = [
  stage('Deleted or corrupt write', 'Record object and failure time'),
  stage('Retained version or backup', 'Identify the last usable state'),
  stage('Restore and verify', 'Measure elapsed time and validate content'),
];
const dataDecision = [
  stage('Client operation', 'Object, mounted share or VM block device'),
  stage('Storage interface', 'Pick the matching service'),
  stage('Recovery requirement', 'Validate redundancy and restore separately'),
];
const access = (client, need, service, interfaceName) => [
  stage(client, need),
  stage(service, interfaceName),
  stage('Recovery evidence', 'Verify a representative read or restore'),
];

const publicDelivery = [
  stage('Public resident browser', 'Internet HTTPS request'),
  stage('Azure Front Door', 'Global edge and configured web controls'),
  stage('Public status site', 'Separate public-site origin'),
];
const privateDelivery = [
  stage('Staff branch', 'Approved hybrid connectivity'),
  stage('Private Application Gateway', 'Regional HTTP listener'),
  stage('Records API', 'Workload identity and app authorization'),
];
const privateLookup = [
  stage('Caller’s DNS resolver', 'Query the normal database name'),
  stage('Private DNS path', 'Check zone linkage and forwarding'),
  stage('Resolver answer', 'Expected private endpoint IP'),
];
const dataPath = [
  stage('Records API', 'Use intended route and applicable rules'),
  stage('Database private endpoint', 'Private IP reachable in the VNet'),
  stage('Database service', 'Authenticate and authorize the operation'),
];

const monitor = [
  stage('Source signal', 'Metric, request log or available trace'),
  stage('Scoped observation', 'Resource, branch, result and time'),
  stage('Alert rule', 'Compare observed value with criteria'),
  stage('Responder action', 'Route, receive and acknowledge'),
];
const delivery = [
  stage('Alert fired', 'Confirm occurrence, scope and time'),
  stage('Processing rules', 'Check scope, suppression and actions'),
  stage('Action group', 'Check configured receiver and actions'),
  stage('Receiver result', 'Look for delivery, then acknowledgement'),
];

const storyboards = {
  '4.3.2': {
    0: chapter('intro',
      frame(null, 'Choose an interface and a recovery design', dataDecision, 0,
        'Start with what the caller does. Then choose what failures the data must survive and how much recovery time is available.')),
    1: chapter('mechanism',
      frame(null, 'Read scanned documents as objects', access('Records app', 'Fetch one stored scan by key', 'Azure Blob Storage', 'Object API'), 1,
        'Rehydrate a representative archived scan and read it through the application path. Record the object, tier and elapsed time.'),
      frame('uses Azure Files', 'Mount a share for the legacy importer', access('Legacy importer', 'Open files under a shared path', 'Azure Files', 'Supported SMB or NFS share'), 1,
        'Confirm the required share protocol and access checks with an actual read and write from the importer.'),
      frame('puts VM guest volumes', 'Attach a block device to a VM', access('Virtual machine', 'Read and write guest volume blocks', 'Azure Managed Disks', 'Attached block storage'), 1,
        'Verify the expected disk is attached and the guest can read the mounted volume after recovery.'),
      frame('It rehearses a representative blob retrieval', 'Check the recovered copy', archive, 2,
        'Track the blob version, location and age. Test the same tier and access path the incident runbook will use.')),
    3: chapter('example',
      frame(null, 'Measure archive recovery against one hour', archive, 1,
        'An archived blob must be rehydrated before a normal read. Time the request through a successful content check and compare with the 60-minute goal.')),
    4: chapter('prompt',
      frame(null, 'The team relies only on geo-replication', [
        stage('Primary copy', 'An accidental delete occurred'),
        stage('Geo-replicated copy', 'The only proposed recovery measure'),
      ], 1,
        'The delete was accidental. Identify the recovery evidence you would ask for before accepting the design.')),
    5: chapter('resolution',
      frame(null, 'Recover from retained history', restore, 1,
        'Live replication can reproduce a bad change. Check retention and permissions on the version or backup and rehearse restoring the required state.'),
      frame('Verify the replication destination', 'Check recovery locations against policy', restore, 1,
        'Verify the region for the secondary copy and the permitted restore target. Choose an eligible configuration for data that must stay in-region.')),
  },
  '4.3.3': {
    0: chapter('intro',
      frame(null, 'Find the traffic path before testing controls', privateDelivery, 0,
        'Treat public ingress, the branch application and workload egress as separate flows. Check controls on the path the request actually takes.')),
    1: chapter('mechanism',
      frame(null, 'Deliver the public status site at the edge', publicDelivery, 1,
        'Send an Internet HTTPS probe for the public hostname and verify Front Door routing to the intended status-site origin.'),
      frame('to staff through private hybrid connectivity', 'Deliver Records through a private listener', privateDelivery, 1,
        'From an approved branch, verify private DNS and the next hop. Check stateful NSG rules on the applicable subnet or interface and then test HTTPS.'),
      frame('database using the supported private endpoint', 'Reach data through the private endpoint', dataPath, 1,
        'From the API environment, verify the name resolves to the expected private IP. Test endpoint connectivity and authorized data access independently.')),
    3: chapter('example',
      frame(null, 'The branch selected a public IP', privateLookup, 2,
        'Compare the answer and resolver from the affected branch with a working VNet caller. The same database hostname can produce different answers.'),
      frame('team corrects DNS in scope', 'Verify the branch’s private DNS path', privateLookup, 1,
        'Trace the branch forwarder into the intended private DNS configuration. Requery before retesting the approved database path.')),
    4: chapter('prompt',
      frame(null, 'A branch sees a public database answer', [
        stage('Check a working VNet', 'Private endpoint reachable'),
        stage('Compare the affected branch', 'Database name returns a public IP'),
      ], 1,
        'The application VNet can already reach the private endpoint. Name one observation you would collect at the branch first.')),
    5: chapter('resolution',
      frame(null, 'Check resolution at the affected source', privateLookup, 1,
        'Record branch resolver, queried name and returned addresses. Verify the forwarding target and the virtual network’s private-zone linkage.'),
      frame('Assess regional resilience', 'Test the approved private path', privateDelivery, 1,
        'Verify the route and applicable network rules, then test TLS and the workload response. Check Azure Firewall only when the selected path uses it.')),
  },
  '4.3.6': {
    0: chapter('intro',
      frame(null, 'Trace evidence from source to action', monitor, 0,
        'Start with a known request or event. Match its resource, timestamp and branch through collection, rule evaluation and receiver history.')),
    1: chapter('mechanism',
      frame(null, 'Pick a signal that can answer the question', monitor, 0,
        'Use supported metrics for numeric trends. Use request rows for branch and status detail, and traces where instrumentation provides them.'),
      frame('A diagnostic setting routes applicable', 'Find the signal in the expected store', monitor, 1,
        'Check the source, destination and ingestion time. Provider diagnostic logs and instrumented request rows can arrive through different collection paths.'),
      frame('three-errors-and-20%-error condition', 'Evaluate a count and a rate', monitor, 2,
        'Apply both criteria in the same five-minute branch window. Calculate errors divided by observed requests and track missing data separately.'),
      frame('Verify firing, the applicable action group', 'Verify delivery after firing', delivery, 2,
        'Check which action group applies and whether a processing rule affected delivery. Use receiver evidence to confirm acknowledgement.')),
    3: chapter('example',
      frame(null, 'East crosses both alert thresholds', monitor, 2,
        'East recorded 3 errors in 5 requests. That is 60%, above the 20% threshold, and the count reaches three errors.'),
      frame('emits no rows in the window', 'Distinguish success from missing data', monitor, 1,
        'West recorded four successful requests. No North request rows arrived in the window, so there is no observed error rate for North.'),
      frame('investigation branches into East notification', 'Follow two different investigations', delivery, 3,
        'East fired without acknowledgement, so check delivery. For North, generate a known test request and locate the first missing observation.')),
    4: chapter('prompt',
      frame(null, 'The alert fired and the engineer got no message', monitor, 3,
        'Pick the next observation and explain how it distinguishes a delivery problem from a rule-evaluation problem.')),
    5: chapter('resolution',
      frame(null, 'Trace the fired alert to its receiver', delivery, 2,
        'Read the actual alert occurrence. Compare its configured action group, applicable processing rules and receiver delivery history.'),
      frame('The query may use a different window', 'Recreate what the rule could see', monitor, 2,
        'Match the historical window, dimensions and data freshness. A later query can use different samples and produce a different result.')),
  },
};

export function azureDepthFrames(lessonId, scene, index) {
  const entry = storyboards[lessonId.replaceAll('-', '.')]?.[index];
  return entry?.type === scene.type ? entry.frames : [];
}
