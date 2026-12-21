import { readdir, readFile } from 'node:fs/promises';
import {
  validateChangeset,
  parseRecordFile,
  RecordParseError,
  readRecordAt,
  countOwnedNames,
} from '../lib/pr.js';

const REPO = process.env.GITHUB_REPOSITORY;
const PR = process.env.PR_NUMBER;
const TOKEN = process.env.GITHUB_TOKEN;
const BASE_SHA = process.env.BASE_SHA;
const HEAD_SHA = process.env.HEAD_SHA;

const REQUIRED = { GITHUB_REPOSITORY: REPO, PR_NUMBER: PR, GITHUB_TOKEN: TOKEN, BASE_SHA, HEAD_SHA };
const missing = Object.entries(REQUIRED)
  .filter(([, value]) => !value)
  .map(([key]) => key);

if (missing.length > 0) {
  console.error(`validate-pr: missing required environment variable(s): ${missing.join(', ')}`);
  process.exit(1);
}

const api = (path) =>
  fetch(`https://api.github.com${path}`, {
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });

// Thin wrappers around the lib functions, providing only the real GitHub
// API fetcher. The counting and parsing logic lives in lib/pr.js where it
// can be tested without env vars (issue #84).
const readAt = (path, ref) => readRecordAt(path, ref, { api: (p) => api(`/repos/${REPO}${p}`) });

// Eligibility is read from the PR author's public GitHub profile, the same two
// fields the session carries into evaluateClaim on the website. Throwing rather
// than returning null on a transport failure matters: validateChangeset treats a
// throw as "could not check" and fails the PR closed.
async function getUser(login) {
  const res = await api(`/users/${encodeURIComponent(login)}`);
  if (!res.ok) throw new Error(`GET /users/${login} -> ${res.status}`);
  const u = await res.json();
  return { created_at: u.created_at, public_repos: u.public_repos };
}

// Counted from the domains/ directory of this job's checkout, which is the base
// branch (see validate.yml), not over the contents API: that API lists at most
// 1,000 entries of a directory, so every record past the first 1,000 names was
// left out and their owners read as owning nothing. Reading each file over the
// API would also cost one request per record.
const countOwned = (login) =>
  countOwnedNames(login, {
    listDomainEntries: async () =>
      (await readdir('domains', { withFileTypes: true }))
        .map((e) => ({ name: e.name, type: e.isFile() ? 'file' : 'dir' })),
    readRecord: async (filePath) => parseRecordFile(filePath, await readFile(filePath, 'utf8')),
  });

const prRes = await api(`/repos/${REPO}/pulls/${PR}`);
if (!prRes.ok) {
  console.error(`validate-pr: failed to fetch PR #${PR} from ${REPO}: ${prRes.status} ${prRes.statusText}`);
  process.exit(1);
}
const { user } = await prRes.json();

const filesRes = await api(`/repos/${REPO}/pulls/${PR}/files`);
if (!filesRes.ok) {
  console.error(`validate-pr: failed to fetch changed files for PR #${PR}: ${filesRes.status} ${filesRes.statusText}`);
  process.exit(1);
}
const files = await filesRes.json();

// A RecordParseError is a finding about the pull request, not a crash, so it
// is reported through the same channel as every other finding below. Anything
// else escaping validateChangeset is genuinely unexpected and still fails
// loudly with its stack, which is what a maintainer needs to debug it.
let result;
try {
  result = await validateChangeset({
    files: files.map((f) => ({
      filename: f.filename,
      status: f.status,
      previous_filename: f.previous_filename,
    })),
    prAuthor: user.login,
    readFile: (p) => readAt(p, HEAD_SHA),
    readBase: (p) => readAt(p, BASE_SHA),
    getUser,
    countOwnedNames: countOwned,
  });
} catch (err) {
  if (!(err instanceof RecordParseError)) throw err;
  console.error('Registry validation failed:');
  console.error(`  - ${err.message}`);
  process.exit(1);
}

if (!result.ok) {
  console.error('Registry validation failed:');
  for (const err of result.errors) console.error(`  - ${err}`);
  process.exit(1);
}

console.log('Registry validation passed.');
