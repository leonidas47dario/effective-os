// Deploy one tier: node scripts/deploy.mjs uat|production
//
// Creates the tier's D1 database on first run, applies migrations, uploads
// secrets and deploys. Run by .github/workflows/deploy.yml after a build; also
// works from a laptop after `npx wrangler login`.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';

const tier = process.argv[2];
if (tier !== 'uat' && tier !== 'production') {
  console.error('Usage: node scripts/deploy.mjs uat|production');
  process.exit(1);
}

const CONFIG = 'wrangler.deploy.json';
const SECRETS = '.secrets.json';
const wrangler = (args, capture = false) =>
  execFileSync('npx', ['wrangler', ...args], { encoding: 'utf8', stdio: ['ignore', capture ? 'pipe' : 'inherit', 'inherit'] });

// wrangler.jsonc only uses whole-line comments.
const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8').replace(/^\s*\/\/.*$/gm, ''));
const db = config.env[tier].d1_databases[0];

const findDb = () => JSON.parse(wrangler(['d1', 'list', '--json'], true)).find((d) => d.name === db.database_name)?.uuid;
let id = findDb();
if (!id) {
  console.log(`Creating database ${db.database_name}`);
  wrangler(['d1', 'create', db.database_name]);
  id = findDb();
}
if (!id) throw new Error(`Database ${db.database_name} was not found after creating it`);
db.database_id = id;
writeFileSync(CONFIG, JSON.stringify(config, null, 2));

const target = ['--config', CONFIG, '--env', tier];
try {
  wrangler(['d1', 'migrations', 'apply', 'DB', '--remote', ...target]);

  // Secrets are additive: anything not listed here keeps its deployed value.
  const secrets = {};
  for (const name of ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'NOTION_CLIENT_ID', 'NOTION_CLIENT_SECRET'])
    if (process.env[name]) secrets[name] = process.env[name].trim();
  // TOKEN_KEY encrypts stored Notion tokens. Each tier gets its own, once:
  // replacing it would make every stored token unreadable.
  if (!deployedSecrets().includes('TOKEN_KEY')) secrets.TOKEN_KEY = randomBytes(32).toString('base64');
  writeFileSync(SECRETS, JSON.stringify(secrets), { mode: 0o600 });
  wrangler(['deploy', ...target, '--secrets-file', SECRETS]);
  if (!secrets.GOOGLE_CLIENT_ID) console.log('::warning::GOOGLE_CLIENT_ID is not set, so Google sign-in is off unless it was deployed earlier.');
} finally {
  rmSync(SECRETS, { force: true });
  rmSync(CONFIG, { force: true });
}

function deployedSecrets() {
  try {
    return JSON.parse(execFileSync('npx', ['wrangler', 'secret', 'list', ...target, '--format', 'json'], { encoding: 'utf8', stdio: 'pipe' })).map((s) => s.name);
  } catch (err) {
    // Only "this Worker does not exist yet" means there are no secrets.
    const out = `${err.stdout ?? ''}${err.stderr ?? ''}`;
    if (/10007|does not exist|not found/i.test(out)) return [];
    console.error(out);
    throw err;
  }
}
