import { describe, expect, it } from 'vitest';
import { probeTursoLocal, probeTursoCloud } from '../../scripts/probe/turso';
import { probeKodoCloud } from '../../scripts/probe/kodo';
import { probeEditorLocal } from '../../scripts/probe/editor';
import { probeHostingLocal } from '../../scripts/probe/hosting';

describe('T00 actual feasibility probes', () => {
  it('checks CAS, FK, rollback, unique active names and Chinese queries on local libSQL', async () => {
    const results = await probeTursoLocal();
    for (const name of ['concurrent-cas', 'foreign-keys', 'rollback', 'partial-unique', 'chinese-like']) {
      expect(results.find((result) => result.name === name)?.status).toBe('PASS');
    }
  });

  it('does not label unverified remote Turso behavior as passed', async () => {
    const result = await probeTursoCloud({});
    expect(result.status).toBe('BLOCKED');
  });

  it('does not label unverified private Kodo HTTPS, range or billing as passed', async () => {
    const results = await probeKodoCloud({});
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((result) => result.status === 'BLOCKED')).toBe(true);
  });

  it('checks GFM and unknown-syntax serialization instead of assuming round-trip', () => {
    const results = probeEditorLocal();
    expect(results.find((result) => result.name === 'gfm-roundtrip')?.status).toBe('PASS');
    expect(results.find((result) => result.name === 'unknown-syntax-roundtrip')?.status).not.toBe('PASS');
  });

  it('checks Node and Argon2 locally and reserves hosting assertions for real hosts', async () => {
    const results = await probeHostingLocal();
    expect(results.find((result) => result.name === 'node-runtime')?.status).toBe('PASS');
    expect(results.find((result) => result.name === 'argon2')?.status).toBe('PASS');
    expect(results.find((result) => result.name === 'host-runtime')?.status).toBe('BLOCKED');
  });
});
