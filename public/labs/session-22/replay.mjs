import { readFileSync } from 'node:fs';

const sample = readFileSync(new URL('./requests.csv', import.meta.url), 'utf8');
const [header, ...rows] = sample.trim().split(/\r?\n/);
if (header !== 'time,branch,status') {
  throw new Error('Expected the header time,branch,status from the lab sample.');
}

const start = Date.parse('2025-05-01T10:00:00Z');
const end = Date.parse('2025-05-01T10:05:00Z');
const branches = new Map([
  ['east', { requests: 0, errors: 0 }],
  ['west', { requests: 0, errors: 0 }],
  ['north', { requests: 0, errors: 0 }],
]);

for (const row of rows) {
  const [time, branch, status, extra] = row.split(',');
  const timestamp = Date.parse(time);
  const counts = branches.get(branch);
  if (!Number.isFinite(timestamp) || !counts || !/^[1-5]\d\d$/.test(status) || extra !== undefined) {
    throw new Error(`Unexpected synthetic sample row: ${row}`);
  }
  if (timestamp < start || timestamp >= end) continue;
  counts.requests += 1;
  if (Number(status) >= 500) counts.errors += 1;
}

console.log('Rule window: 10:00:00 through 10:04:59 UTC, 2025-05-01');
for (const [branch, { requests, errors }] of branches) {
  if (requests === 0) {
    console.log(`${branch}: no samples; check data freshness separately.`);
    continue;
  }
  const errorRate = errors / requests;
  const fires = errors >= 3 && errorRate >= 0.2;
  console.log(`${branch}: ${errors}/${requests} errors (${(errorRate * 100).toFixed(0)}%); ${fires ? 'condition met' : 'condition below threshold'}.`);
}

console.log('Separate exercise observation: East fired; acknowledgement at the receiver is missing.');
