import { readFileSync } from 'node:fs';

function finite(value, name, minimum = 0) {
  if (!Number.isFinite(value) || value < minimum) {
    throw new Error(name + ' must be a number of at least ' + minimum + '.');
  }
  return value;
}

function time(value, name) {
  if (typeof value !== 'string' || !value.endsWith('Z') || !Number.isFinite(Date.parse(value))) {
    throw new Error(name + ' must be an ISO date and time in UTC.');
  }
  return Date.parse(value);
}

try {
  const { capacity, cutover, recovery } = JSON.parse(readFileSync(process.argv[2] ?? 'case.json', 'utf8'));
  const replicas = finite(capacity.replicas, 'replicas', 1);
  const unavailable = finite(capacity.unavailable, 'unavailable');
  if (!Number.isInteger(replicas) || !Number.isInteger(unavailable) || unavailable > replicas) {
    throw new Error('Replica counts must be whole numbers and unavailable cannot exceed replicas.');
  }
  const survivorRate = (replicas - unavailable) * finite(capacity.testedRatePerReplica, 'tested rate');
  const peak = finite(capacity.peakRequestsPerSecond, 'peak demand');
  const requiredRate = peak * (1 + finite(capacity.reservePercent, 'reserve percent') / 100);
  const throughput = finite(cutover.sustainedMiBPerSecond, 'sustained throughput');
  if (throughput === 0) throw new Error('Sustained throughput must be above zero.');
  const copyMinutes = finite(cutover.deltaGiB, 'delta') * 1024 / throughput / 60;
  const totalMinutes = copyMinutes + finite(cutover.validationMinutes, 'validation time') +
    finite(cutover.contingencyMinutes, 'contingency time');
  const window = finite(cutover.windowMinutes, 'cutover window');
  const point = time(recovery.cleanPoint, 'clean recovery point');
  const disruption = time(recovery.disruption, 'disruption time');
  const accepted = time(recovery.serviceAccepted, 'service acceptance');
  if (point > disruption || accepted < disruption) {
    throw new Error('Expected the clean point, disruption and service acceptance in that order.');
  }
  const loss = (disruption - point) / 60000;
  const elapsed = (accepted - disruption) / 60000;
  const rpo = finite(recovery.rpoMinutes, 'recovery point objective');
  const rto = finite(recovery.rtoMinutes, 'recovery time objective');
  const checks = [
    [survivorRate >= requiredRate, 'Surviving capacity ' + survivorRate.toFixed(1) + ' req/s; required with reserve ' + requiredRate.toFixed(1)],
    [totalMinutes <= window, 'Cutover ' + totalMinutes.toFixed(1) + ' min including validation and contingency; budget ' + window],
    [loss <= rpo, 'Data loss ' + loss.toFixed(1) + ' min; RPO ' + rpo],
    [elapsed <= rto, 'Service recovery ' + elapsed.toFixed(1) + ' min; RTO ' + rto],
  ];
  for (const [passed, description] of checks) console.log((passed ? 'PASS ' : 'FAIL ') + description);
  const ready = checks.every(([passed]) => passed);
  console.log('Worksheet: ' + (ready ? 'MEETS ESTIMATED LIMITS' : 'HOLD'));
  console.log('Check real workload, data and recovery evidence separately.');
  process.exitCode = ready ? 0 : 1;
} catch (error) {
  console.error('Invalid case: ' + error.message);
  process.exitCode = 2;
}
