import { readFileSync } from 'node:fs';

const file = process.argv[2] ?? new URL('./estate.json', import.meta.url);
const estate = JSON.parse(readFileSync(file, 'utf8'));
const day = 86400000;
const cutoff = Date.parse(estate.planDate);
if (!Number.isFinite(cutoff)) throw new Error('Set a valid planDate.');

for (const cohort of estate.cohorts) {
  const issues = [];
  const deadline = Date.parse(cohort.supportUntil);
  const daysRemaining = Math.floor((deadline - cutoff) / day);
  if (!Number.isFinite(deadline)) {
    issues.push('support milestone missing');
  } else if (daysRemaining < cohort.leadDays + cohort.bufferDays) {
    issues.push('refresh or exception decision needed within support window');
  }
  if (!cohort.rehearsedUpgradePath.length ||
      cohort.rehearsedUpgradePath[0] !== cohort.runningRelease ||
      cohort.rehearsedUpgradePath.at(-1) !== cohort.targetRelease) {
    issues.push('no rehearsed path from running release to target');
  }
  if (!cohort.featureEntitlementConfirmed) issues.push('required entitlement unresolved');
  if (!cohort.restoreRehearsed || !cohort.recoveryAccessConfirmed) {
    issues.push('usable restore or independent recovery access unresolved');
  }

  const status = issues.length ? 'HOLD' : 'READY FOR PILOT REVIEW';
  const horizon = Number.isFinite(daysRemaining) ? `${daysRemaining} days to support milestone` : 'support horizon unknown';
  console.log(`${cohort.name}: ${status} (${horizon})`);
  for (const issue of issues) console.log(`  - ${issue}`);
}
