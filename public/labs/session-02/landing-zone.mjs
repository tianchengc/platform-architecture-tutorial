import { readFileSync } from 'node:fs';

const path = process.argv[2] ?? 'request.json';
const request = JSON.parse(readFileSync(path, 'utf8'));
const scope = '/alder/workloads/internal/records-prod';
const baselineScope = '/alder/workloads/internal';
const permissions = {
  'records-deployer': ['application.write'],
  'records-auditor': ['application.read'],
};
const deployment = new Map();

function within(child, parent) {
  return child === parent || child.startsWith(parent + '/');
}

function verify(request) {
  const candidate = request.candidate;
  const probes = request.probes;
  const authorized = within(request.scope, scope) &&
    permissions['records-deployer'].includes('application.write');
  const inheritedGuardrail = within(request.scope, baselineScope);
  const checks = [
    ['Request has an accountable owner and known product', request.owner === 'records-team' &&
      request.environment === 'prod' && request.classification === 'internal'],
    ['Subscription is attached to the internal management group', inheritedGuardrail],
    ['Deployment identity can write in the Records production scope', authorized],
    ['Placement and resource properties meet the internal policy', inheritedGuardrail &&
      candidate.region === 'canadacentral' && candidate.publicIngress === false],
    ['Address reservation matches the non-overlapping range for this request', request.addressSpace === '10.42.16.0/24'],
    ['Client gets the expected private address', probes.name === 'records.alder.example' &&
      probes.resolvedAddress === '10.42.16.20'],
    ['Route, firewall rule, and return flow permit HTTPS', probes.routePresent === true &&
      probes.firewallAllows443 === true && probes.responseReceived === true],
    ['Expected diagnostic record reaches the shared destination', candidate.diagnosticsConnected === true],
    ['Recovery owner supplied evidence of a restore exercise', candidate.restoreEvidence === true],
  ];
  return checks;
}

function vend(request) {
  if (deployment.has(request.requestId)) {
    return { ready: true, reused: true, checks: [] };
  }

  const checks = verify(request);
  const ready = checks.every(([, passed]) => passed);
  if (ready) {
    deployment.set(request.requestId, request.scope);
  }
  return { ready, reused: false, checks };
}

const result = vend(request);
for (const [label, passed] of result.checks) {
  process.stdout.write(`${passed ? 'PASS' : 'FAIL'}  ${label}\n`);
}
process.stdout.write(`Handoff: ${result.ready ? 'READY' : 'BLOCKED'}\n`);
if (result.ready) {
  const replay = vend(request);
  process.stdout.write(`Replay: ${replay.reused ? 'reused the request result' : 'created another result'}\n`);
}
process.exitCode = result.ready ? 0 : 1;
