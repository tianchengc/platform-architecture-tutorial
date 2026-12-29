export const networkingSlug = 'networking';

export const networkLabs = [
  { slug: 'foundations', title: 'From cable to application', summary: 'Prove link, addressing, and the first forwarding decision.', minutes: 12 },
  { slug: 'campus', title: 'Campus switching and recovery', summary: 'Separate loop control, bundled links, gateway failover, and queues.', minutes: 14 },
  { slug: 'routing', title: 'Routing by evidence', summary: 'Trace route learning, installation, and forwarding as separate decisions.', minutes: 13 },
  { slug: 'wireless', title: 'Wi-Fi access and roaming', summary: 'Follow a client through radio coverage, association, and authorization.', minutes: 14 },
  { slug: 'branch', title: 'Branch WAN and policy', summary: 'Choose an overlay path and verify breakout, backhaul, and return traffic.', minutes: 13 },
  { slug: 'fabric', title: 'Data centre fabrics', summary: 'Trace a workload across leaf–spine, VXLAN, and an ACI policy boundary.', minutes: 14 },
  { slug: 'azure', title: 'Private access and failover in Azure', summary: 'Verify name resolution, route selection, application response, and backup path.', minutes: 14 },
  { slug: 'operations', title: 'Network changes and assurance', summary: 'Use inventory, device state, and client-path tests to verify a change.', minutes: 13 },
];

const lessonLabs = {
  '3.3.1': 'foundations', '3.3.2': 'azure', '3.3.3': 'branch', '3.3.4': 'operations',
  '3.5.1': 'foundations', '3.5.2': 'campus', '3.5.3': 'branch', '3.5.4': 'wireless',
  '3.5.5': 'fabric', '3.5.6': 'fabric', '3.5.7': 'routing', '3.5.8': 'operations',
  '3.5.9': 'campus', '4.2.2': 'azure', '4.3.3': 'azure', '4.3.6': 'operations',
};

export function getRelatedNetworkLab(lessonId) {
  return networkLabs.find(({ slug }) => slug === lessonLabs[lessonId]);
}
