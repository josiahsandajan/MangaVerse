import { useEffect, useState } from 'react';
import { apiRequest } from '../data/api';

const READ_EVENT = 'mangaverse:notifications-read';

export function refreshUnreadNotifications() {
  window.dispatchEvent(new Event(READ_EVENT));
}

export function useUnreadNotifications(userId, menuOpen) {
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!userId) return undefined;
    let controller;

    async function refresh() {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      try {
        const { unreadCount } = await apiRequest('/notifications/unread-count', { signal: request.signal });
        if (!request.signal.aborted) setResult({ userId, unreadCount });
      } catch {
        // Keep the last known count if a background refresh fails.
      }
    }

    refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener(READ_EVENT, refresh);
    return () => {
      controller?.abort();
      window.removeEventListener('focus', refresh);
      window.removeEventListener(READ_EVENT, refresh);
    };
  }, [userId, menuOpen]);

  return result?.userId === userId ? result?.unreadCount ?? 0 : 0;
}
