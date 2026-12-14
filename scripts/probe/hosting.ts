import argon2 from 'argon2';
import type { ProbeResult } from './turso';

export async function probeHostingLocal(): Promise<ProbeResult[]> {
  const major = Number(process.versions.node.split('.')[0]);
  const results: ProbeResult[] = [{ name: 'node-runtime', status: major === 22 ? 'PASS' : 'FAIL',
    evidence: `Local Node ${process.versions.node}; candidate baseline is Node 22 (not a host-runtime proof)` }];
  try {
    const hash = await argon2.hash('disposable probe password', { type: argon2.argon2id });
    const verified = await argon2.verify(hash, 'disposable probe password');
    results.push({ name: 'argon2', status: verified ? 'PASS' : 'FAIL',
      evidence: 'Local native Argon2id hash/verify on disposable input; neither password nor hash retained' });
  } catch (error) {
    results.push({ name: 'argon2', status: 'FAIL',
      evidence: `Local Argon2id failed (${error instanceof Error ? error.name : 'unknown error'})` });
  }
  results.push({ name: 'host-runtime', status: 'BLOCKED', evidence: 'No host deployed or probed',
    blocker: 'Verify target Node runtime, terms, body limits, region RTT and browser streaming/thumbnail separately' });
  return results;
}
