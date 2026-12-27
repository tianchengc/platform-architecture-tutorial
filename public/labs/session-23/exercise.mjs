#!/usr/bin/env node
import { readFileSync } from 'node:fs';

const baselinePath = new URL('./cases.json', import.meta.url);
const fixtureCases = new Set(['baseline', 'policy', 'state', 'network', 'stale']);

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function verifyPrivatePolicy(proposal, expected) {
  if (proposal?.publicAccess !== false) return 'Public access must be explicitly disabled.';
  if (proposal.scope !== expected.scope || proposal.objectId !== expected.objectId) {
    return 'The proposal targets a different scope or synthetic object.';
  }
  if (proposal.privateZone !== expected.privateZone || proposal.virtualNetwork !== expected.virtualNetwork ||
      proposal.linkedNetwork !== expected.virtualNetwork) {
    return 'The proposal does not link the expected private namespace to the intended network.';
  }
  return null;
}

function verifyPlan(plan, expected) {
  if (!/^1\.\d+$/.test(plan.format_version ?? '') ||
      plan.errored === true || plan.complete === false || !Array.isArray(plan.resource_changes)) {
    return 'The plan was not a supported complete Terraform JSON plan.';
  }
  const [resource] = plan.resource_changes;
  if (plan.resource_changes.length !== 1 || resource?.address !== 'terraform_data.landing_zone_slice') {
    return 'The plan must contain exactly the one modeled landing-zone slice.';
  }
  const operations = resource.change?.actions;
  if (operations?.length !== 1 || !['no-op', 'create', 'update'].includes(operations[0])) {
    return 'An unexpected, destructive, or replacement action needs its own review.';
  }
  return verifyPrivatePolicy(resource.change.after?.input, expected);
}

function observeRuntime(observed, expected) {
  if (observed.publicAccess !== false) return 'The observed workload no longer meets the private exposure requirement.';
  if (observed.linkedNetwork !== expected.virtualNetwork || observed.observedAddress !== expected.expectedAddress) {
    return 'The synthetic source no longer resolves the expected private address through the linked namespace.';
  }
  if (observed.routeReachable !== true) return 'The synthetic route check failed after successful name resolution.';
  return null;
}

function seed(scenario, desired) {
  const workspace = {
    approval: { release: desired.release, scope: desired.scope, serial: 4 },
    state: { serial: 4, scope: desired.scope, objectId: desired.objectId },
    proposal: { ...desired },
    observed: { ...desired, observedAddress: desired.expectedAddress, routeReachable: true },
  };
  switch (scenario) {
    case 'policy':
      workspace.proposal.publicAccess = true;
      break;
    case 'state':
      workspace.state.objectId = 'synthetic-unverified-41';
      break;
    case 'network':
      workspace.observed.linkedNetwork = 'net-other-synthetic';
      workspace.observed.observedAddress = null;
      break;
    case 'stale':
      workspace.state.serial = 5;
      break;
  }
  return workspace;
}

function inspect(workspace, desired) {
  const { approval, state, proposal, observed } = workspace;
  if (state.scope !== observed.scope || state.objectId !== observed.objectId) {
    return ['HOLD', 'ownership', 'Compare the state binding, independently observed object, and verified snapshot before any apply.'];
  }
  if (approval.release !== proposal.release || approval.scope !== proposal.scope || approval.serial !== state.serial) {
    return ['HOLD', 'approval', 'The approved release or state serial is stale. Build and independently review a fresh plan.'];
  }
  const policyFailure = verifyPrivatePolicy(proposal, desired);
  if (policyFailure) return ['HOLD', 'policy', policyFailure];
  const workflowFailure = observeRuntime(observed, desired);
  if (workflowFailure) return ['DRIFT', 'runtime', workflowFailure];
  return ['PASS', 'verification', 'The modeled scope, binding, policy, expected private answer, and synthetic route agree.'];
}

function recover(scenario, workspace, desired) {
  switch (scenario) {
    case 'policy':
      workspace.proposal.publicAccess = desired.publicAccess;
      workspace.proposal.release = desired.release + '-reviewed';
      workspace.approval.release = workspace.proposal.release;
      return 'Reject the proposal and restore the explicit private setting in a newly reviewed proposal.';
    case 'state':
      workspace.state.objectId = desired.objectId;
      return 'Simulate restoring the independently verified binding for the same single owner. The observed infrastructure was never changed.';
    case 'network':
      workspace.observed.linkedNetwork = desired.linkedNetwork;
      workspace.observed.observedAddress = desired.expectedAddress;
      return 'Simulate reverting the out-of-band private link change after reviewing the scoped diff.';
    case 'stale':
      workspace.approval.serial = workspace.state.serial;
      return 'Simulate fresh approval after a new plan against the current serial.';
  }
}

function show(label, [status, stage, evidence]) {
  console.log(`${label}: ${status} | ${stage} | ${evidence}`);
  return status === 'PASS' ? 0 : 2;
}

try {
  const [scenario = 'baseline', option, ...rest] = process.argv.slice(2);
  const { desired } = readJson(baselinePath);
  if (scenario === 'plan' && option && rest.length === 0) {
    const failure = verifyPlan(readJson(option), desired);
    process.exitCode = show('PLAN POLICY', failure
      ? ['HOLD', 'plan policy', failure]
      : ['PASS', 'plan policy', 'The local plan satisfies the declared slice policy. No apply has occurred.']);
  } else if (fixtureCases.has(scenario) && (!option || option === '--recover') && rest.length === 0) {
    const workspace = seed(scenario, desired);
    process.exitCode = show('BEFORE', inspect(workspace, desired));
    if (option === '--recover') {
      const action = recover(scenario, workspace, desired);
      if (!action) throw Error('Choose a fault scenario for recovery.');
      console.log('ACTION: ' + action);
      process.exitCode = show('AFTER', inspect(workspace, desired));
    }
  } else {
    throw Error('Use baseline, policy, state, network, or stale with optional --recover. For Terraform JSON use plan followed by a file path.');
  }
} catch (error) {
  console.error('Local exercise error: ' + error.message);
  process.exitCode = 1;
}
