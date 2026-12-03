import { useApi } from '../../../lib/api.ts';

export interface ShoutAuthor {
  _id: string;
  username: string;
  display_name?: string;
  avatar_url?: string;
}

export interface ShoutMessage {
  _id: string;
  author_id: ShoutAuthor;
  body: string;
  pinned: boolean;
  created_at: string;
}

export function useShoutboxApi() {
  const api = useApi();

  return {
    /** Shared friend feed: own + friends' shouts */
    getFeed: () => api.get<ShoutMessage[]>('/shoutbox'),
    /** A user's wall as their profile shows it (owner + their friends) */
    getWall: (userId: string) => api.get<ShoutMessage[]>(`/shoutbox/wall/${userId}`),
    /** wallOwnerId: write on that user's profile wall (they + their friends see it) */
    postShout: (body: string, wallOwnerId?: string) =>
      api.post<ShoutMessage>('/shoutbox', { body, wall_owner_id: wallOwnerId }),
    deleteShout: (id: string) =>
      api.delete<{ deleted: boolean }>(`/shoutbox/message/${id}`),

    /** Private thread: only the viewer and this one friend */
    getPrivateFeed: (friendId: string) =>
      api.get<ShoutMessage[]>(`/shoutbox/private/${friendId}`),
    postPrivateShout: (friendId: string, body: string) =>
      api.post<ShoutMessage>(`/shoutbox/private/${friendId}`, { body }),
    deletePrivateShout: (id: string) =>
      api.delete<{ deleted: boolean }>(`/shoutbox/private/message/${id}`),
  };
}
