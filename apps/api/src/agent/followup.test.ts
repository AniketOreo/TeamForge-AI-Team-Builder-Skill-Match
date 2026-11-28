import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pickReplacement } from './replacement.js';

const run = {
  selected: 'available',
  options: [
    { key: 'best', team: [{ role: 'Backend', pick: { userId: 'a', name: 'Asha' }, alternates: [{ userId: 'b', name: 'Bilal' }] }] },
    { key: 'available', team: [{ role: 'Backend', pick: { userId: 'c', name: 'Chen' }, alternates: [{ userId: 'd', name: 'Dev' }] }] },
  ],
};

test('follow-up picks the next person for the declined role, selected option first', () => {
  assert.equal(pickReplacement(run, 'backend', new Set(['c']))?.name, 'Dev');
  assert.equal(pickReplacement(run, 'Backend', new Set(['c', 'd']))?.name, 'Asha');
  assert.equal(pickReplacement(run, 'Backend', new Set(['a', 'b', 'c', 'd'])), null);
  assert.equal(pickReplacement(run, 'Designer', new Set()), null);
});
