/**
 * Which shouts a wall shows. A shout is either a broadcast (no wall_owner_id,
 * goes to the author's friends) or a post on one person's wall (wall_owner_id
 * set, seen by that person and their friends).
 *
 * - Profile wall of `ownerId`: posts on that wall + broadcasts by `people`
 *   (the owner and their friends).
 * - Feed (ownWallOnly = false): broadcasts by `people` + posts on any of their
 *   walls, so a post on B's wall reaches only B and B's friends.
 */
export function wallFilter<Id>(ownerId: Id, people: Id[], ownWallOnly: boolean) {
  return {
    $or: [
      { wall_owner_id: null, author_id: { $in: people } },
      { wall_owner_id: ownWallOnly ? ownerId : { $in: people } },
    ],
  };
}
