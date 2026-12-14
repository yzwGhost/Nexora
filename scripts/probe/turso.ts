import { createClient, type Client } from '@libsql/client';

export type EvidenceStatus = 'PASS' | 'FAIL' | 'BLOCKED';
export type ProbeResult = {
  name: string;
  status: EvidenceStatus;
  evidence: string;
  blocker?: string;
};

const pass = (name: string, evidence: string): ProbeResult => ({ name, status: 'PASS', evidence });
const fail = (name: string, evidence: string): ProbeResult => ({ name, status: 'FAIL', evidence });

async function check(client: Client, name: string, run: () => Promise<string>): Promise<ProbeResult> {
  try {
    return pass(name, await run());
  } catch (error) {
    // The probe reports only an error class, never an exception with a URL or secret.
    return fail(name, `failed (${error instanceof Error ? error.name : 'unknown error'})`);
  }
}

/** Run isolated disposable local libSQL checks; no production schema or user records. */
export async function probeTursoLocal(): Promise<ProbeResult[]> {
  const db = createClient({ url: ':memory:' });
  try {
    await db.execute('PRAGMA foreign_keys=ON');
    await db.execute('CREATE TABLE parent (id INTEGER PRIMARY KEY, revision INTEGER NOT NULL)');
    await db.execute('CREATE TABLE child (id INTEGER PRIMARY KEY, parent_id INTEGER NOT NULL REFERENCES parent(id))');
    await db.execute('INSERT INTO parent VALUES (1,1)');
    const results: ProbeResult[] = [];

    results.push(await check(db, 'concurrent-cas', async () => {
      const writes = await Promise.all(Array.from({ length: 2 }, () =>
        db.execute('UPDATE parent SET revision=revision+1 WHERE id=1 AND revision=1')));
      const successes = writes.filter((write) => write.rowsAffected === 1).length;
      const current = await db.execute('SELECT revision FROM parent WHERE id=1');
      if (successes !== 1 || current.rows[0]?.revision !== 2) throw new Error('CASInvariant');
      return `2 concurrent conditional UPDATE calls; successes=${successes}, revision=${current.rows[0].revision}`;
    }));

    results.push(await check(db, 'foreign-keys', async () => {
      const enabled = await db.execute('PRAGMA foreign_keys');
      if (enabled.rows[0]?.foreign_keys !== 1) throw new Error('ForeignKeysDisabled');
      try {
        await db.execute('INSERT INTO child VALUES (1,999)');
      } catch {
        return 'PRAGMA foreign_keys=1; orphan INSERT rejected';
      }
      throw new Error('OrphanAccepted');
    }));

    results.push(await check(db, 'rollback', async () => {
      const tx = await db.transaction('write');
      try {
        await tx.execute('INSERT INTO parent VALUES (2,1)');
        await tx.rollback();
      } catch (error) {
        await tx.rollback();
        throw error;
      }
      const found = await db.execute('SELECT id FROM parent WHERE id=2');
      if (found.rows.length !== 0) throw new Error('RollbackFailed');
      return 'INSERT inside write transaction; rollback left zero rows';
    }));

    results.push(await check(db, 'partial-unique', async () => {
      await db.execute('CREATE TABLE item (id INTEGER PRIMARY KEY, parent_id INTEGER, name_key TEXT, deleted_at INTEGER)');
      await db.execute('CREATE UNIQUE INDEX item_active_name ON item(parent_id,name_key) WHERE deleted_at IS NULL');
      await db.execute("INSERT INTO item VALUES (1,1,'same',NULL)");
      let rejected = false;
      try { await db.execute("INSERT INTO item VALUES (2,1,'same',NULL)"); } catch { rejected = true; }
      await db.execute("INSERT INTO item VALUES (3,1,'same',1)");
      if (!rejected) throw new Error('ActiveDuplicateAccepted');
      return 'active duplicate rejected; deleted duplicate accepted';
    }));

    results.push(await check(db, 'chinese-like', async () => {
      await db.execute('CREATE TABLE searchable (text TEXT NOT NULL)');
      await db.execute({ sql: 'INSERT INTO searchable (text) VALUES (?)', args: ['中文绘画记录'] });
      const match = await db.execute({ sql: 'SELECT text FROM searchable WHERE text LIKE ? ESCAPE \'\\\'', args: ['%绘画%'] });
      const single = await db.execute({ sql: 'SELECT text FROM searchable WHERE text LIKE ? ESCAPE \'\\\'', args: ['%画%'] });
      if (match.rows.length !== 1 || single.rows.length !== 1) throw new Error('ChineseLikeFailed');
      return 'bound LIKE matches both 绘画 and 画';
    }));

    results.push(await check(db, 'local-trigram', async () => {
      await db.execute('CREATE VIRTUAL TABLE trigram_probe USING fts5(text, tokenize="trigram")');
      await db.execute({ sql: 'INSERT INTO trigram_probe(text) VALUES (?)', args: ['中文绘画记录'] });
      const hit = await db.execute({ sql: 'SELECT rowid FROM trigram_probe WHERE text MATCH ?', args: ['中文绘'] });
      if (hit.rows.length !== 1) throw new Error('TrigramMismatch');
      return 'local FTS5 trigram indexed a three-character CJK search; remote support still unverified';
    }));
    return results;
  } finally {
    db.close();
  }
}

export async function probeTursoCloud(config: Record<string, string | undefined>): Promise<ProbeResult> {
  if (config.NEXORA_CLOUD_PROBE_AUTHORIZED !== '1' || !config.TURSO_DATABASE_URL || !config.TURSO_AUTH_TOKEN) {
    return {
      name: 'turso-remote', status: 'BLOCKED', evidence: 'No remote request performed',
      blocker: 'Dedicated test DB credentials and explicit cloud-probe/cost authorization required',
    };
  }
  // Never run DDL on an endpoint without independent test-only destination confirmation.
  if (config.NEXORA_TEST_DATABASE_CONFIRMED !== '1') {
    return {
      name: 'turso-remote', status: 'BLOCKED', evidence: 'No remote request performed',
      blocker: 'Set NEXORA_TEST_DATABASE_CONFIRMED=1 only after confirming this is an isolated disposable test DB',
    };
  }
  const db = createClient({ url: config.TURSO_DATABASE_URL, authToken: config.TURSO_AUTH_TOKEN });
  try {
    const result = await db.execute('SELECT sqlite_version() AS version');
    // A connectivity check is not evidence for CAS, FK, rollback, FTS, quota or snapshots.
    return pass('turso-connectivity', `Remote SELECT succeeded; SQLite version=${String(result.rows[0]?.version)}; capability checks remain BLOCKED`);
  } catch (error) {
    return fail('turso-connectivity', `Remote SELECT failed (${error instanceof Error ? error.name : 'unknown error'})`);
  } finally {
    db.close();
  }
}
