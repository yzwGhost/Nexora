import { probeTursoCloud } from './turso';
import { probeKodoCloud } from './kodo';

const config = process.env;
const results = [await probeTursoCloud(config), ...await probeKodoCloud(config)];
for (const result of results) console.log(JSON.stringify(result));
if (results.some((result) => result.status === 'FAIL')) process.exitCode = 1;
