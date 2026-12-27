#!/usr/bin/env node
import { readFileSync } from 'node:fs';

const [scenario = 'baseline', input] = process.argv.slice(2);
const casesPath = input ?? new URL('./cases.json', import.meta.url);

try {
  const fixtures = JSON.parse(readFileSync(casesPath, 'utf8'));
  if (!Object.hasOwn(fixtures, scenario)) {
    throw Error('Use baseline, drift, missing-state, wrong-state, or locked.');
  }
  const { desired, binding, observation, writer } = fixtures[scenario];
  if (writer) {
    console.log(`HOLD: writer ${writer} holds this state. Check whether the job is active.`);
  } else if (!binding) {
    console.log('HOLD: the address is unbound. Verify state and existing ownership before release.');
  } else if (!observation || binding !== observation.id || observation.scope !== desired.scope) {
    console.log('HOLD: the binding and observed object do not establish the expected scope and identity.');
  } else if (observation.retention === desired.retention) {
    console.log(`NO-OP: ${observation.id} already retains records for ${desired.retention} days.`);
  } else {
    console.log(`UPDATE: ${observation.id} retention from ${observation.retention} to ${desired.retention} days.`);
  }
} catch (error) {
  console.error(`Invalid local input: ${error.message}`);
  process.exitCode = 1;
}
