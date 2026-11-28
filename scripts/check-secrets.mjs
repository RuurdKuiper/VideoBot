import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const key = process.env.OPENAI_API_KEY;
const files = [];
async function walk(dir) {
  for (const item of await fs.readdir(dir, { withFileTypes: true })) {
    const name = path.join(dir, item.name);
    if (item.isDirectory()) await walk(name); else files.push(name);
  }
}
await walk('dist');
for (const file of files) {
  const data = await fs.readFile(file);
  if (key && data.includes(Buffer.from(key))) throw new Error('Secret scan failed; remove build output before publishing.');
  if (/sk-(?:proj-)?[A-Za-z0-9_-]{40,}/.test(data.toString('utf8')))
    throw new Error('A possible API credential was found in the distribution.');
  if (/\.(env|ipynb)$/i.test(file) || /(?:^|\/)(?:namib)(?:\/|$)/.test(file))
    throw new Error('Private source data found in distribution.');
}
console.log('Distribution checked: no testing API key, environment files, notebook, or private trip directory.');
if (process.argv.includes('--staged')) {
  const names = execFileSync('git', ['diff', '--cached', '--name-only', '--diff-filter=ACMRT', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
  for (const name of names) {
    if (/^(?:namib|music|artifacts|test-results|node_modules|dist)\//.test(name) || /^\.env(?:$|\.)/.test(name) && name !== '.env.example')
      throw new Error('Private/generated content is staged: ' + name);
    const bytes = execFileSync('git', ['show', ':' + name], { maxBuffer: 50 * 1024 * 1024 });
    if (key && bytes.includes(Buffer.from(key)) || /sk-(?:proj-)?[A-Za-z0-9_-]{40,}/.test(bytes.toString('utf8')))
      throw new Error('Possible secret in staged content; publication stopped.');
  }
  console.log('Staged source checked:', names.length, 'files; no private footage, local music source directory, environment secrets, or test artifacts.');
}
