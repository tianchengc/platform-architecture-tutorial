import { readFileSync } from 'node:fs';

const path = process.argv[2] ?? 'request.json';
const baselineScope = '/alder/workloads/internal';
const appScope = baselineScope + '/records-prod/app';
const roleAssignments = new Map([
  ['records-deployer', { scope: appScope, actions: ['application.write'] }],
  ['records-auditor', { scope: appScope, actions: ['application.read'] }],
]);
const deployment = new Map();

function within(child, parent) {
  return child === parent || child.startsWith(parent + '/');
}

function loadRequest(source) {
  const request = JSON.parse(readFileSync(source, 'utf8'));
  const expected = {
    requestId: request?.requestId,
    owner: request?.owner,
    environment: request?.environment,
    classification: request?.classification,
    scope: request?.scope,
    deploymentPrincipal: request?.deploymentPrincipal,
    addressSpace: request?.addressSpace,
    'candidate.region': request?.candidate?.region,
    'probes.name': request?.probes?.name,
    'probes.resolvedAddress': request?.probes?.resolvedAddress,
  };
  for (const [name, value] of Object.entries(expected)) {
    if (typeof value !== 'string' || !value.trim()) {
      throw new Error(`${name} must be a non-empty string.`);
    }
  }
  const flags = {
    'candidate.publicIngress': request.candidate.publicIngress,
    'probes.routePresent': request.probes.routePresent,
    'probes.firewallAllows443': request.probes.firewallAllows443,
    'probes.responseReceived': request.probes.responseReceived,
    'probes.diagnosticEventReceived': request.probes.diagnosticEventReceived,
    'probes.restoreVerified': request.probes.restoreVerified,
  };
  for (const [name, value] of Object.entries(flags)) {
    if (typeof value !== 'boolean') {
      throw new Error(`${name} must be true or false.`);
    }
  }
  return request;
}

function verify(request) {
  const candidate = request.candidate;
  const probes = request.probes;
  const assignment = roleAssignments.get(request.deploymentPrincipal);
  const authorized = Boolean(assignment && within(request.scope + '/app', assignment.scope) &&
    assignment.actions.includes('application.write'));
  const inheritedGuardrail = within(request.scope, baselineScope);
  const checks = [
    ['Request has an accountable owner and known product', request.owner === 'records-team' &&
      request.environment === 'prod' && request.classification === 'internal'],
    ['Subscription is attached to the internal management group', inheritedGuardrail],
    ['Deployment identity can write in the Records production scope', authorized],
    ['Placement and resource properties meet the internal policy', inheritedGuardrail &&
      candidate.region === 'canadacentral' && candidate.publicIngress === false],
    ['Requested address range matches the reservation for this example', request.addressSpace === '10.42.16.0/24'],
    ['Client gets the expected private address', probes.name === 'records.alder.example' &&
      probes.resolvedAddress === '10.42.16.20'],
    ['Route, firewall rule, and return flow permit HTTPS', probes.routePresent === true &&
      probes.firewallAllows443 === true && probes.responseReceived === true],
    ['Expected diagnostic event reached the shared destination', probes.diagnosticEventReceived],
    ['Recovery owner verified a representative restore', probes.restoreVerified],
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

try {
  const request = loadRequest(path);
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
} catch (error) {
  process.stderr.write(`Could not read the lab request: ${error.message}\n`);
  process.exitCode = 2;
}
