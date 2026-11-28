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

import { namesToRemove } from './refineParse.js';

test('refine drops only the people the instruction names', () => {
  const people = [{ userId: 'a', name: 'Asha Rao' }, { userId: 'b', name: 'Bilal Khan' }];
  assert.deepEqual(namesToRemove('swap Asha for someone free on weekends', people), ['a']);
  assert.deepEqual(namesToRemove('replace bilal khan and asha', people), ['a', 'b']);
  assert.deepEqual(namesToRemove('also add a designer', people), []);
});
