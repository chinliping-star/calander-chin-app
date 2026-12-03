import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wallFilter } from '../src/modules/shoutbox/wall-filter.ts';

test("B's profile wall: posts on B's wall + broadcasts by B and friends", () => {
  assert.deepEqual(wallFilter('B', ['B', 'A', 'C'], true), {
    $or: [
      { wall_owner_id: null, author_id: { $in: ['B', 'A', 'C'] } },
      { wall_owner_id: 'B' },
    ],
  });
});

test('feed: posts on walls of the viewer or their friends only', () => {
  assert.deepEqual(wallFilter('C', ['C', 'B'], false).$or[1], { wall_owner_id: { $in: ['C', 'B'] } });
});
