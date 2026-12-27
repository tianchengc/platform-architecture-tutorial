#!/usr/bin/env node
import { readFileSync } from 'node:fs';

const [scenario = 'ready', input] = process.argv.slice(2);
const casesPath = input ?? new URL('./cases.json', import.meta.url);

function classify(caseData) {
  const { mode, approved, observed, proposal } = caseData;
  if (mode === 'observe') {
    if (!observed.readSucceeded) return ['UNKNOWN', 'The read failed. Scope coverage must be investigated.'];
    if (observed.retention !== proposal.retention) {
      return ['REVIEW', `Retention observed at ${observed.retention} days, expected ${proposal.retention}. Decide whether to codify, revert or seek an exception.`];
    }
    return ['PASS', 'The observed managed setting matches the expected value.'];
  }
  if (approved.scope !== observed.identityScope) return ['HOLD', 'The job identity does not match the intended scope.'];
  if (approved.revision !== observed.revision || approved.stateVersion !== observed.stateVersion) {
    return ['HOLD', 'Approval is stale for the current revision or state. Review a fresh preview.'];
  }
  if (proposal.publicAccess !== false) return ['HOLD', 'The private baseline requires public access explicitly disabled.'];
  if (mode === 'import') {
    if (observed.owner || !observed.objectId || observed.objectId !== proposal.objectId) {
      return ['HOLD', 'The import does not establish a single owner and the expected object identity.'];
    }
    if (proposal.actions.length !== 1 || proposal.actions[0] !== 'import') {
      return ['HOLD', 'Separate the behavior change from the import-only decision.'];
    }
    return ['PASS', 'Import-only proposal matches the existing object. Verify runtime after adoption.'];
  }
  if (proposal.actions.some((action) => action === 'delete' || action === 'replace')) {
    return ['HOLD', 'A destructive action needs separate authorization and recovery evidence.'];
  }
  return ['PASS', 'Simulated release matches current approval. Verify the live service after any real apply.'];
}

try {
  const cases = JSON.parse(readFileSync(casesPath, 'utf8'));
  if (!Object.hasOwn(cases, scenario)) {
    throw Error('Use ready, stale, public-access, wrong-scope, drift, observation-error, import, or import-mismatch.');
  }
  const [status, evidence] = classify(cases[scenario]);
  console.log(`${status}: ${evidence}`);
} catch (error) {
  console.error(`Invalid local input: ${error.message}`);
  process.exitCode = 1;
}
