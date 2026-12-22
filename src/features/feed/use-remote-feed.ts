import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { api } from '@/services/api';
import { getApiErrorMessage } from '@/services/api-client';
import { mapRemotePage, mapSocialPost } from './remote-feed';
import type { FeedItem } from './data';
export type RemoteFeedMode = 'latest' | 'following' | 'hot' | 'vendors' | 'social';
export function useRemoteFeed(enabled: boolean, ownerId: string | undefined, ready: boolean) {
  const [mode, setMode] = useState<RemoteFeedMode>('hot');
  const key = `${ownerId ?? 'guest'}:${mode}`;
  const [state, setState] = useState({ key, items: [] as FeedItem[], loading: false, loadingMore: false, error: '', nextOffset: null as number | null });
  const epoch = useRef(0), busy = useRef(false), offset = useRef<number | null>(null);
  const productOffset = useRef<number | null>(0);
  const socialOffset = useRef<number | null>(0);
  const controller = useRef<AbortController | null>(null);
  const fetchPage = useCallback(async (reset: boolean, silent = false) => {
    if (!enabled || !ready || (!reset && (busy.current || offset.current === null))) return;
    if (silent && busy.current) return;
    if (reset) { epoch.current++; controller.current?.abort(); productOffset.current = 0; socialOffset.current = 0; }
    const current = epoch.current;
    busy.current = true;
    const abort = new AbortController(); controller.current = abort;
    if (!silent) setState(previous => ({ ...previous, key, loading: reset, loadingMore: !reset, error: '', ...(previous.key === key ? {} : { items: [], nextOffset: null }) }));
    try {
      const [productPage, socialPage] = await Promise.all([
        mode === 'social' || productOffset.current === null ? Promise.resolve({ posts: [], nextOffset: null }) : api.request(`/feed?mode=${mode}&limit=20&offset=${productOffset.current}`, { signal: abort.signal }),
        (mode === 'social' || (mode === 'following' && !!ownerId)) && socialOffset.current !== null ? api.social.feed({ limit: 20, offset: socialOffset.current, ...(mode === 'following' ? { filter: 'following' } : {}) }) : Promise.resolve({ posts: [], nextOffset: null }),
      ]);
      const productResult = mapRemotePage(productPage);
      const socialResult = { items: socialPage.posts.map(mapSocialPost).filter((item: FeedItem | null): item is FeedItem => item !== null), nextOffset: socialPage.nextOffset };
      const page = mode === 'social'
        ? { items: socialResult.items, nextOffset: socialResult.nextOffset }
        : mode === 'following'
          ? { items: [...productResult.items, ...socialResult.items].sort((a, b) => b.createdAt - a.createdAt), nextOffset: productResult.nextOffset ?? socialResult.nextOffset }
          : { items: productResult.items, nextOffset: productResult.nextOffset };
      if (current !== epoch.current || abort.signal.aborted) return;
      productOffset.current = productResult.nextOffset;
      socialOffset.current = socialResult.nextOffset;
      offset.current = page.nextOffset;
      setState(previous => {
        const items = reset ? page.items : [...previous.items, ...page.items];
        const unique = [...new Map(items.map(item => [item.id, item])).values()].sort((a, b) => b.createdAt - a.createdAt);
        return { key, items: unique, loading: false, loadingMore: false, error: '', nextOffset: page.nextOffset };
      });
    } catch (error) {
      if (current !== epoch.current || abort.signal.aborted) return;
      if (!silent) setState(previous => ({ ...previous, loading: false, loadingMore: false, error: getApiErrorMessage(error) }));
    } finally { if (current === epoch.current) busy.current = false; }
  }, [enabled, key, mode, ready]);
  useEffect(() => {
    offset.current = null;
    void fetchPage(true);
    return () => { epoch.current++; controller.current?.abort(); busy.current = false; };
  }, [fetchPage]);
  useEffect(() => {
    if (!enabled || !ready) return;
    const timer = setInterval(() => { if (AppState.currentState === 'active') void fetchPage(true, true); }, 30000);
    return () => clearInterval(timer);
  }, [enabled, ready, fetchPage]);
  const refresh = useCallback(() => fetchPage(true), [fetchPage]);
  const loadMore = useCallback(() => fetchPage(false), [fetchPage]);
  const visible = state.key === key ? state : { ...state, items: [], error: '', nextOffset: null, loading: enabled && ready };
  return { ...visible, mode, setMode, refresh, loadMore };
}
