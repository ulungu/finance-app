import { useSyncExternalStore } from 'react';

import { EMPTY_FILTER, type FeedFilter } from '@/domain/feed';

/**
 * Search/filters of the «Операции» feed, shared so the command palette can open the feed filtered
 * (e.g. by a category) and «Выгрузить в Excel» exports exactly what is shown.
 */
let current: FeedFilter = EMPTY_FILTER;
const listeners = new Set<() => void>();

export function setFeedFilter(f: FeedFilter): void {
  current = f;
  listeners.forEach((l) => l());
}

export function getFeedFilter(): FeedFilter {
  return current;
}

export function useFeedFilter(): [FeedFilter, (f: FeedFilter) => void] {
  const value = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => current,
  );
  return [value, setFeedFilter];
}
