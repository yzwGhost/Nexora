import type { ProbeResult } from './turso';

/** Never infer remote privacy, HTTPS, access controls or billing from a local SDK. */
export async function probeKodoCloud(config: Record<string, string | undefined>): Promise<ProbeResult[]> {
  const names = ['private-anonymous-access', 'single-key-insert-only', 'size-limit-stat', 'delete-retry',
    'https-domain', 'cors-range-disposition', 'account-billing'];
  const authorized = config.NEXORA_CLOUD_PROBE_AUTHORIZED === '1'
    && config.NEXORA_TEST_BUCKET_CONFIRMED === '1'
    && Boolean(config.QINIU_ACCESS_KEY && config.QINIU_SECRET_KEY && config.QINIU_BUCKET
      && config.QINIU_REGION && config.QINIU_PRIVATE_BASE_URL);
  return names.map((name) => ({
    name: `kodo-${name}`,
    status: 'BLOCKED',
    evidence: 'No Kodo request performed; no private-bucket or billing assertion made',
    blocker: authorized
      ? 'Remote probe implementation and bounded test/cleanup audit required before this capability can pass'
      : 'Explicit cost authorization, dedicated private test bucket, credentials and HTTPS domain required',
  }));
}
