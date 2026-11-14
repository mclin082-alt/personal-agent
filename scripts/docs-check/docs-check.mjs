#!/usr/bin/env node
// Docs check (ADR 0037 §6), run by `pnpm check`:
// 1. Every chat tool in the code has a row in docs/design/agent/tools.md, and every row is a tool in the code.
// 2. Every relative link in the repository's Markdown points to a file or folder that exists.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const problems = [];

// 1. Tools
const toolsCode = readFileSync(join(root, 'app/server/src/modules/understanding/tools.ts'), 'utf8');
const inCode = new Set([...toolsCode.matchAll(/^\s*name: '([a-z_]+)',$/gm)].map((m) => m[1]));
const toolsDoc = readFileSync(join(root, 'docs/design/agent/tools.md'), 'utf8');
const section = toolsDoc.split(/^## /m).find((s) => s.startsWith('Every tool')) ?? '';
const inDoc = new Set([...section.matchAll(/^\| `([a-z_]+)` \|/gm)].map((m) => m[1]));
for (const t of inCode) if (!inDoc.has(t)) problems.push(`tools.md: tool \`${t}\` is in the code but has no row`);
for (const t of inDoc) if (!inCode.has(t)) problems.push(`tools.md: row \`${t}\` is not a tool in the code`);
if (inCode.size === 0) problems.push('tools.ts: no tool names found (did the definition format change?)');

// 2. Links
const skipDirs = new Set(['node_modules', '.git', 'dist', 'work', 'private', 'evidence', 'results']);
function* markdownFiles(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      if (!skipDirs.has(e.name)) yield* markdownFiles(join(dir, e.name));
    } else if (e.name.endsWith('.md')) yield join(dir, e.name);
  }
}
const linkRe = /\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
for (const file of markdownFiles(root)) {
  const text = readFileSync(file, 'utf8').replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
  for (const m of text.matchAll(linkRe)) {
    const target = m[1];
    if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('#') || target.startsWith('<')) continue;
    let path = target.split('#')[0].split('?')[0];
    try {
      path = decodeURIComponent(path);
    } catch {}
    // docs/delivery/evidence/ is git-ignored on purpose (AGENTS.md): it exists only on the original machine.
    if (!path || /(^|\/)evidence\//.test(path)) continue;
    const abs = path.startsWith('/') ? join(root, path) : resolve(dirname(file), path);
    if (!existsSync(abs)) problems.push(`${relative(root, file)}: broken link ${target}`);
    else if (abs.endsWith('.md') && !statSync(abs).isFile()) problems.push(`${relative(root, file)}: link to folder ${target}`);
  }
}

if (problems.length) {
  console.error(`docs check: ${problems.length} problem(s)\n${problems.map((p) => `  - ${p}`).join('\n')}`);
  process.exit(1);
}
console.log(`docs check: ${inCode.size} tools match tools.md; all relative links resolve`);
