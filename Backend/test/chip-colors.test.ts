import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hostColor } from '../src/modules/meetups/chip-colors.ts';

const colors = [
  { user_id: 'host', color: '#22c55e' },
  { user_id: 'friend', color: '#3b82f6' }, // old pick from before host-only colours
];

test('everyone gets the host colour', () => {
  assert.equal(hostColor(colors, 'host'), '#22c55e');
});

test("a friend's old pick is ignored", () => {
  assert.equal(hostColor([{ user_id: 'friend', color: '#3b82f6' }], 'host'), null);
});

test('no colours at all', () => {
  assert.equal(hostColor([], 'host'), null);
  assert.equal(hostColor(undefined, 'host'), null);
});
