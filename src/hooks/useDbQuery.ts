import { addDatabaseChangeListener } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState, type DependencyList } from 'react';

/**
 * Runs an async DB query and re-runs it whenever the database changes
 * (any insert/update/delete) or `deps` change. Keeps screens fresh after forms save.
 */
export function useDbQuery<T>(query: () => Promise<T>, deps: DependencyList = []) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<Error | null>(null);
  const queryRef = useRef(query);
  useEffect(() => {
    queryRef.current = query;
  });
  const runId = useRef(0);

  const run = useCallback(() => {
    const id = ++runId.current;
    queryRef
      .current()
      .then((res) => {
        if (id === runId.current) {
          setData(res);
          setError(null);
        }
      })
      .catch((e: unknown) => {
        if (id === runId.current) setError(e instanceof Error ? e : new Error(String(e)));
      });
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(run, deps);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sub = addDatabaseChangeListener(() => {
      // Several statements usually arrive together (e.g. a transaction) — refresh once.
      clearTimeout(timer);
      timer = setTimeout(run, 50);
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [run]);

  return { data, error, reload: run, loading: data === undefined && error === null };
}
