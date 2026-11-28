import assert from 'node:assert/strict';
import test from 'node:test';
import { beginTrust, demoPolicy, remainingTrust, standardPolicy } from '../lib/trust-policy.ts';

test('demo trust reaches the warning and expires at the exact idle deadline', () => {
  const trust = beginTrust(0);
  assert.equal(remainingTrust(trust, 10_000, demoPolicy), demoPolicy.warning);
  assert.equal(remainingTrust(trust, 19_999, demoPolicy), 1);
  assert.equal(remainingTrust(trust, 20_000, demoPolicy), 0);
});

test('new activity extends idle time but cannot extend the absolute cap', () => {
  const trust = beginTrust(0);
  trust.activity = 110_000;
  assert.equal(remainingTrust(trust, 120_000, standardPolicy), 110_000);
  trust.activity = standardPolicy.absolute - 1;
  assert.equal(remainingTrust(trust, standardPolicy.absolute - 1, standardPolicy), 1);
  assert.equal(remainingTrust(trust, standardPolicy.absolute, standardPolicy), 0);
});

test('short app switches preserve trust; a long switch or clock rollback expires it', () => {
  const trust = { ...beginTrust(0), backgrounded: 1000, observed: 1000 };
  assert.ok(remainingTrust(trust, 6000, standardPolicy));
  assert.equal(remainingTrust(trust, 31_000, standardPolicy), 0);
  assert.equal(remainingTrust(trust, 999, standardPolicy), 0);
});
