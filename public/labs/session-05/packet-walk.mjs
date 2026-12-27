import { isIPv4 } from 'node:net';

const campus = {
  ip: '10.10.10.23', gateway: '10.10.10.1',
  laptopMac: '02:00:00:10:00:23', gatewayMac: '02:00:00:10:00:01',
  access: ['Campus laptop', 'Campus access switch', 'Distribution gateway', 'Campus core'],
};
const branch = {
  ip: '10.11.10.23', gateway: '10.11.10.1',
  laptopMac: '02:00:00:11:00:23', gatewayMac: '02:00:00:11:00:01',
  access: ['Branch laptop', 'Branch access switch', 'Branch edge gateway'],
};
const dc = {
  ip: '10.40.16.20', prefix: '10.40.16.0/24', name: 'records-dc.alder.example',
  firewall: 'DC firewall A',
  service: ['DC firewall A', 'DC border leaf', 'Fabric spine', 'Workload leaf', 'Records DC front end'],
};
const azure = {
  ip: '10.42.16.20', prefix: '10.42.16.0/24', name: 'records.alder.example',
  firewall: 'Azure hub firewall A',
  service: ['Azure hub firewall A', 'Production spoke', 'Records private listener'],
};
const paths = new Map([
  ['campus-dc', { origin: campus, target: dc, nextHop: 'Campus core', transport: [] }],
  ['branch-dc', { origin: branch, target: dc, nextHop: 'Outer tunnel toward DC WAN edge', transport: ['SD-WAN tunnel over selected transport', 'DC WAN edge'] }],
  ['campus-azure', { origin: campus, target: azure, nextHop: 'Campus core toward customer edge', transport: ['Customer edge', 'ExpressRoute circuit', 'Microsoft edge', 'Azure ExpressRoute gateway'] }],
  ['branch-azure', { origin: branch, target: azure, nextHop: 'Site-to-site tunnel interface', transport: ['Site-to-site IPsec tunnel', 'Azure VPN Gateway'] }],
]);
const faults = new Set(['none', 'join-denied', 'dns-wrong', 'neighbor-missing', 'specific-route-missing', 'policy-deny', 'asymmetric-return']);

function invoke(args) {
  const [scenario = 'campus-dc', fault = 'none'] = args;
  if (args.length > 2 || !paths.has(scenario) || !faults.has(fault)) {
    console.error('Usage: node packet-walk.mjs [campus-dc | branch-dc | campus-azure | branch-azure] [fault]');
    console.error('Faults:', [...faults].join(', '));
    return 2;
  }

  const { origin, target, nextHop, transport } = paths.get(scenario);
  console.log('Case:', scenario, 'Fault:', fault);
  const stop = (boundary, reason) => {
    console.error('STOP', boundary + ':', reason);
    return 1;
  };

  if (fault === 'join-denied') return stop('ACCESS', 'This closed-mode port rejected the endpoint. No DHCP exchange was allowed in this scenario.');
  console.log('ACCESS: authorization admitted the endpoint to its assigned network.');
  console.log('DHCP: simulated lease', origin.ip + '/24', 'gateway', origin.gateway, 'resolver 10.24.0.53.');

  const resolved = fault === 'dns-wrong' ? '192.0.2.99' : target.ip;
  console.log('DNS:', target.name, '->', resolved);
  if (resolved !== target.ip) return stop('DNS', 'The lookup answered, but the address differs from the approved service address.');

  if (fault === 'neighbor-missing') return stop('ARP', 'No IPv4 neighbor entry for the local gateway; there is no first-hop Ethernet destination.');
  console.log('ARP: local next hop', origin.gateway, '->', origin.gatewayMac);
  console.log('FRAME: Ethernet', origin.laptopMac, '->', origin.gatewayMac, '| IP', origin.ip, '->', resolved, '| TCP destination port 443.');

  const routes = [{ prefix: '10.0.0.0/8', destination: 'Generic private transit' }];
  if (fault !== 'specific-route-missing') routes.push({ prefix: target.prefix, destination: nextHop });
  const route = mostSpecific(resolved, routes);
  if (!route) return stop('ROUTE', 'No matching route.');
  console.log('ROUTE:', route.prefix, 'via', route.destination);
  if (route.destination !== nextHop) return stop('ROUTE', 'The broader entry matched when the specific service route was removed.');
  console.log('EXPECTED PATH:', [...origin.access, ...transport, ...target.service].join(' -> '));

  if (fault === 'policy-deny') return stop('POLICY', target.firewall + ' denied the new TCP 443 flow.');
  console.log('STATE:', target.firewall, 'allowed the new TCP flow and owns its return state.');

  const returnFirewall = fault === 'asymmetric-return'
    ? target.firewall.replace(/ A$/, ' B')
    : target.firewall;
  console.log('RETURN: expected state at', target.firewall, '| observed', returnFirewall);
  if (returnFirewall !== target.firewall) return stop('RETURN', 'In this model, the two devices do not share connection state.');
  console.log('PASS: the simulated request and response both reached their expected endpoints.');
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
