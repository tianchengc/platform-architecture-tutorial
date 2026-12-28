import { isIPv4 } from 'node:net';

const resolver = '10.24.0.53';
const servicePort = 443;
const clientPort = 49152;

const campus = {
  ip: '10.10.10.23',
  prefix: '10.10.10.0/24',
  gateway: '10.10.10.1',
  laptopMac: '02:00:00:10:00:23',
  gatewayMac: '02:00:00:10:00:01',
  access: ['Campus laptop', 'Campus access switch', 'Distribution gateway', 'Campus core'],
};
const branch = {
  ip: '10.11.10.23',
  prefix: '10.11.10.0/24',
  gateway: '10.11.10.1',
  laptopMac: '02:00:00:11:00:23',
  gatewayMac: '02:00:00:11:00:01',
  access: ['Branch laptop', 'Branch access switch', 'Branch edge gateway'],
};
const dc = {
  ip: '10.40.16.20',
  prefix: '10.40.16.0/24',
  name: 'records-dc.alder.example',
  firewall: 'DC firewall A',
  alternateFirewall: 'DC firewall B',
  servicePath: ['DC border leaf', 'Fabric spine', 'Workload leaf'],
  listener: 'Records DC front end',
  listenPort: servicePort,
};
const azure = {
  ip: '10.42.16.20',
  prefix: '10.42.16.0/24',
  name: 'records.alder.example',
  firewall: 'Azure hub firewall A',
  alternateFirewall: 'Azure hub firewall B',
  servicePath: ['Production spoke'],
  listener: 'Records private listener',
  listenPort: servicePort,
};
const paths = new Map([
  ['campus-dc', { origin: campus, target: dc, nextHop: 'Campus core', transport: [] }],
  ['branch-dc', { origin: branch, target: dc, nextHop: 'SD-WAN overlay toward DC WAN edge', transport: ['SD-WAN tunnel over selected transport', 'DC WAN edge'] }],
  ['campus-azure', { origin: campus, target: azure, nextHop: 'Campus core toward customer edge', transport: ['Customer edge', 'ExpressRoute circuit', 'Microsoft edge', 'Azure ExpressRoute gateway'] }],
  ['branch-azure', { origin: branch, target: azure, nextHop: 'Site-to-site tunnel interface', transport: ['Site-to-site IPsec tunnel', 'Azure VPN Gateway'] }],
]);
const faults = new Set([
  'none',
  'join-denied',
  'neighbor-missing',
  'dns-wrong',
  'specific-route-missing',
  'policy-deny',
  'listener-unavailable',
  'return-route-missing',
  'asymmetric-return',
]);

function stop(boundary, reason) {
  console.error('STOP', boundary + ':', reason);
  return 1;
}

function invoke(args) {
  const [scenario = 'campus-dc', fault = 'none'] = args;
  if (args.length > 2 || !paths.has(scenario) || !faults.has(fault)) {
    console.error('Usage: node packet-walk.mjs [campus-dc | branch-dc | campus-azure | branch-azure] [fault]');
    console.error('Faults:', [...faults].join(', '));
    return 2;
  }

  const { origin, target, nextHop, transport } = paths.get(scenario);
  console.log('Case:', scenario, 'Fault:', fault);
  if (fault === 'join-denied') return stop('ACCESS', 'This closed-mode port rejected the endpoint. No DHCP exchange was allowed in this scenario.');
  console.log('ACCESS: authorization admitted the endpoint to its assigned network.');
  const prefixLength = origin.prefix.split('/')[1];
  console.log('DHCP: simulated lease', origin.ip + '/' + prefixLength, 'gateway', origin.gateway, 'resolver', resolver);

  // Both sites use an off-subnet resolver and start with empty DNS and ARP caches.
  console.log('ARP: cache cold. Send a local request for gateway', origin.gateway, 'before querying the off-subnet resolver.');
  if (fault === 'neighbor-missing') {
    return stop('ARP', 'The gateway did not answer the simulated ARP request. The DNS query could not leave the client subnet.');
  }
  console.log('ARP: gateway', origin.gateway, 'answered with MAC', origin.gatewayMac);

  const resolved = fault === 'dns-wrong' ? '192.0.2.99' : target.ip;
  console.log('DNS:', 'resolver', resolver, 'answered', target.name, '->', resolved);
  if (resolved !== target.ip) return stop('DNS', 'The lookup answered, but the address differs from the approved service address.');

  const source = origin.ip + ':' + clientPort;
  const destination = resolved + ':' + servicePort;
  console.log('FRAME: first application-directed frame reuses the gateway MAC.');
  console.log('  Ethernet', origin.laptopMac, '->', origin.gatewayMac, '| TCP SYN', source, '->', destination);

  const routes = [{ prefix: '10.0.0.0/8', nextHop: 'Generic private transit' }];
  if (fault !== 'specific-route-missing') routes.push({ prefix: target.prefix, nextHop });
  const route = mostSpecific(resolved, routes);
  if (!route) return stop('ROUTE', 'No matching route to the service.');
  console.log('ROUTE:', route.prefix, 'via', route.nextHop);
  if (route.nextHop !== nextHop) return stop('ROUTE', 'The broader entry matched when the specific service route was removed.');

  const transit = [...origin.access, ...transport];
  console.log('FORWARD TO INSPECTION:', [...transit, target.firewall].join(' -> '));
  if (fault === 'policy-deny') return stop('POLICY', target.firewall + ' denied the new TCP 443 flow.');
  const replyState = new Map([[target.firewall, destination + ' -> ' + source]]);
  console.log('STATE:', target.firewall, 'permitted the SYN and recorded the pending TCP flow.');

  const servicePath = [...target.servicePath, target.listener];
  console.log('FORWARD TO LISTENER:', [target.firewall, ...servicePath].join(' -> '));
  const listener = fault === 'listener-unavailable' ? null : target.listenPort;
  if (listener !== servicePort) return stop('LISTENER', 'The SYN reached the endpoint, but no TCP listener responded on port 443.');
  const reply = target.ip + ':' + listener + ' -> ' + source;
  console.log('LISTENER:', target.listener, 'received the SYN and sent a SYN-ACK', reply);

  const returnRoutes = [];
  if (fault !== 'return-route-missing') {
    const returnFirewall = fault === 'asymmetric-return' ? target.alternateFirewall : target.firewall;
    returnRoutes.push({ prefix: origin.prefix, nextHop: returnFirewall });
  }
  const reverseRoute = mostSpecific(origin.ip, returnRoutes);
  if (!reverseRoute) return stop('RETURN ROUTE', 'The service-side routing table has no matching route to the client.');
  console.log('RETURN ROUTE:', reverseRoute.prefix, 'via', reverseRoute.nextHop);
  console.log('RETURN TO INSPECTION:', [...servicePath.toReversed(), reverseRoute.nextHop].join(' -> '));
  console.log('RETURN STATE:', 'expected at', target.firewall, '| observed at', reverseRoute.nextHop);
  if (replyState.get(reverseRoute.nextHop) !== reply) {
    return stop('RETURN', 'The firewall on the return path has no state matching this reply. These devices do not share connection state.');
  }
  console.log('RETURN TO CLIENT:', [reverseRoute.nextHop, ...transit.toReversed()].join(' -> '));

  console.log('PASS: the simulated SYN reached the listener and its SYN-ACK returned to the client. TLS and the HTTP response are outside this model.');
  return 0;
}

function ipv4ToInteger(address) {
  if (!isIPv4(address)) throw new Error('Bad lab IPv4 address: ' + address);
  return address.split('.').reduce((value, part) => value * 256 + Number(part), 0);
}

function mostSpecific(destination, routes) {
  const ip = ipv4ToInteger(destination);
  return routes
    .map((route) => {
      const [start, length] = route.prefix.split('/');
      const bits = Number(length);
      const size = 2 ** (32 - bits);
      return { ...route, bits, matches: Math.floor(ip / size) === Math.floor(ipv4ToInteger(start) / size) };
    })
    .filter((route) => route.matches)
    .sort((left, right) => right.bits - left.bits)[0];
}

process.exitCode = invoke(process.argv.slice(2));
