import { probeTursoLocal } from './turso';
import { probeEditorLocal } from './editor';
import { probeHostingLocal } from './hosting';

const results = [...await probeTursoLocal(), ...probeEditorLocal(), ...await probeHostingLocal()];
for (const result of results) console.log(JSON.stringify(result));
if (results.some((result) => result.status === 'FAIL')) process.exitCode = 1;
