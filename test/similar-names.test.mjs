import { test } from 'node:test';
import assert from 'node:assert/strict';
import { claimedNames, similarNames } from '../lib/similar-names.js';

test('suggests names past the old 1,000-entry API cap', () => {
  const names = Array.from({ length: 1500 }, (_, i) => `name${String(i).padStart(4, '0')}`);
  names.push('zora');
  assert.deepEqual(similarNames('zara', names), ['zora']);
});

test('excludes the attempted name and anything more than 2 edits away', () => {
  assert.deepEqual(similarNames('lucas', ['lucas', 'lukas', 'lucasx', 'zzzzz']), ['lukas', 'lucasx']);
});

test('reads every claim in domains/, not just the first thousand', () => {
  const names = claimedNames();
  assert.ok(names.length > 1000, `expected over 1,000 names, got ${names.length}`);
  assert.ok(names.every((n) => !n.endsWith('.json')));
});
