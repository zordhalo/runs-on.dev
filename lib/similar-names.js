// "Did you mean" suggestions for an unclaimed name's page. Names come off disk
// (domains/ ships with /sites/[name] via outputFileTracingIncludes), not the
// GitHub contents API, which caps a directory listing at 1,000 entries and so
// never suggested any name sorting after the first thousand.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

// Simple Levenshtein distance, enough for short subdomain names.
export function editDistance(a, b) {
  const matrix = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) matrix[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
  }
  return matrix[a.length][b.length];
}

// ponytail: names are as fresh as the last deploy (data-only pushes skip it);
// read a synced name index instead if suggestions ever need same-minute claims.
// Suggestions are a nicety: an unreadable directory means none, not a 500.
export function claimedNames(dir = join(process.cwd(), 'domains')) {
  try {
    return readdirSync(dir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => f.slice(0, -5));
  } catch {
    return [];
  }
}

export function similarNames(attempted, names, limit = 3) {
  return names
    .filter((c) => c !== attempted)
    .map((c) => ({ name: c, distance: editDistance(attempted, c) }))
    .filter((s) => s.distance <= 2)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, limit)
    .map((s) => s.name);
}
