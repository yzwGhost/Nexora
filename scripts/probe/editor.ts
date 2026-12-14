import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkStringify from 'remark-stringify';
import type { ProbeResult } from './turso';

export function probeEditorLocal(): ProbeResult[] {
  const processor = unified().use(remarkParse).use(remarkGfm).use(remarkStringify);
  const source = '# 中文标题\n\n- [x] 任务\n\n| 列 | 值 |\n| --- | --- |\n| A | B |\n\n```ts\nconst x = 1\n```\n';
  try {
    const before = processor.parse(source);
    const after = processor.parse(processor.stringify(before));
    const normalize = (value: unknown): unknown => JSON.parse(JSON.stringify(value, (key, entry) => key === 'position' ? undefined : entry));
    const matched = JSON.stringify(normalize(before)) === JSON.stringify(normalize(after));
    return [
      { name: 'gfm-roundtrip', status: matched ? 'PASS' : 'FAIL',
        evidence: matched ? 'GFM AST survived parse → stringify → parse (Chinese, task, table, code); formatting may change'
          : 'GFM AST changed during parse → stringify → parse' },
      { name: 'unknown-syntax-roundtrip', status: 'BLOCKED',
        evidence: 'Milkdown rich-text adapter and unknown-node preservation not tested',
        blocker: 'Validate CodeMirror/Milkdown round-trip before enabling rich-text conversion' },
    ];
  } catch (error) {
    return [{ name: 'gfm-roundtrip', status: 'FAIL',
      evidence: `Local Markdown processor failed (${error instanceof Error ? error.name : 'unknown error'})` }];
  }
}
