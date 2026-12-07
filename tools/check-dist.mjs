// Post-build safety check: fails the build if the public bundle contains
// development output, local file paths, server API calls, admin code,
// email addresses or anything shaped like a secret key.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve('dist');
const files = [];
const walk = async (dir) => {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full);
    else if (/\.(js|html|css|json|map|txt)$/.test(entry.name)) files.push(full);
  }
};
await walk(root);

const rules = [
  ['source map', (name) => name.endsWith('.map')],
  ['React development build (jsxDEV)', (_, text) => text.includes('jsxDEV')],
  ['local file path', (_, text) => /[A-Z]:[\/](?:Users|Motion Editor)/.test(text)],
  ['server API call', (_, text) => /["'`]\/api\//.test(text)],
  ['admin code', (_, text) => /Admin console|\/admin\/overview|Admin access|permission to access MotionForge Admin/.test(text)],
  ['email address', (_, text) => /[A-Za-z0-9._%+-]+@(?:gmail|yahoo|outlook|hotmail|icloud|proton)\.[a-z]+/i.test(text)],
  ['Google API key', (_, text) => /AIza[0-9A-Za-z_-]{30,}/.test(text)],
  ['OpenAI-style key', (_, text) => /\bsk-[A-Za-z0-9_-]{20,}/.test(text)],
  ['Groq key', (_, text) => /\bgsk_[A-Za-z0-9]{20,}/.test(text)],
  ['Google client secret', (_, text) => /GOCSPX-[A-Za-z0-9_-]{10,}/.test(text)],
  ['private key', (_, text) => /-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(text)],
  ['env variable name', (_, text) => /GEMINI_API_KEY|OPENAI_API_KEY|GROQ_API_KEY|AUTH_ENCRYPTION_KEY|GOOGLE_CLIENT_SECRET/.test(text)],
];

const problems = [];
for (const file of files) {
  const text = await readFile(file, 'utf8');
  for (const [label, test] of rules)
    if (test(file, text)) problems.push(`${label}: ${path.relative(root, file)}`);
}

if (problems.length) {
  console.error(`Bundle safety check failed:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`Bundle safety check passed (${files.length} files scanned).`);
