import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { api } from '@/services/api';
import { getApiErrorMessage } from '@/services/api-client';
import { AppConfig } from '@/constants/config';
import { useAuth } from '@/hooks/use-auth';
import { useAppTheme } from '@/hooks/use-app-theme';
import { AppSpinner } from '@/features/experience/app-spinner';
import { Page, Member, Avatar, GText } from '@/features/live/ui';

type StoryResult = { id: string; owner: { id: string; name: string; username?: string; avatarUrl?: string }; media?: { kind: string; url: string }; expiresAt: string };
const url = (value: string) => /^https?:\/\//.test(value) ? value : AppConfig.sharedApiBaseUrl.replace(/\/api\/v2$/, '') + (value.startsWith('/') ? value : '/' + value);

export default function StorySearch() {
  const router = useRouter();
  const { user } = useAuth();
  const { colors } = useAppTheme();
  const [search, setSearch] = useState('');
  const [stories, setStories] = useState<StoryResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [error, setError] = useState('');
  const searchRef = useRef('');
  searchRef.current = search.trim();
  useEffect(() => {
    const term = search.trim();
    if (!term || !user) { setStories([]); setNextOffset(null); setLoading(false); setError(''); return; }
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true); setError('');
      void api.stories.list({ q: term, limit: 100 }).then(result => { if (active) { setStories(result.stories as StoryResult[]); setNextOffset(result.nextOffset); } }).catch(cause => { if (active) setError(getApiErrorMessage(cause)); }).finally(() => { if (active) setLoading(false); });
    }, 300);
    return () => { active = false; clearTimeout(timer); };
  }, [search, user?.id]);
  async function loadMore() {
    const term = search.trim(), offset = nextOffset;
    if (!term || offset === null || loadingMore) return;
    setLoadingMore(true);
    try {
      const result = await api.stories.list({ q: term, limit: 100, offset });
      if (searchRef.current !== term) return;
      setStories(previous => [...new Map([...previous, ...(result.stories as StoryResult[])].map(item => [item.id, item])).values()]);
      setNextOffset(result.nextOffset !== null && result.nextOffset > offset ? result.nextOffset : null);
    } catch (cause) { if (searchRef.current === term) setError(getApiErrorMessage(cause)); }
    finally { setLoadingMore(false); }
  }
  const owners = [...new Map(stories.filter(item => Date.parse(item.expiresAt) > Date.now()).map(item => [item.owner.id, item])).values()];
  return <Page title="Find stories"><Member><View style={{ gap: 14 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 17, backgroundColor: colors.surfaceSecondary, paddingHorizontal: 14 }}><Ionicons name="search-outline" size={21} color={colors.textMuted}/><TextInput autoFocus accessibilityLabel="Search active stories by name or username" value={search} onChangeText={setSearch} placeholder="Search people with stories…" placeholderTextColor={colors.textMuted} style={{ flex: 1, height: 50, color: colors.text }}/>{search ? <Pressable accessibilityLabel="Clear story search" onPress={() => setSearch('')}><Ionicons name="close-circle" size={20} color={colors.textMuted}/></Pressable> : null}</View>
    {!search.trim() ? <GText tone="muted">Find stories by a person’s name or username. Only stories you can view will appear.</GText> : loading ? <AppSpinner color={colors.primary}/> : error ? <GText style={{ color: colors.error }}>{error}</GText> : !owners.length ? <GText tone="muted">No active stories found.</GText> : owners.map(story => <Pressable key={story.owner.id} accessibilityRole="button" accessibilityLabel={`View ${story.owner.name}'s story`} onPress={() => router.push({ pathname: '/story', params: { storyOwnerId: story.owner.id, storyId: story.id } })} style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 16, padding: 12, flexDirection: 'row', gap: 12, alignItems: 'center' }}><Avatar uri={story.owner.avatarUrl} name={story.owner.name} size={48}/><View style={{ flex: 1 }}><GText weight="bold">{story.owner.name}</GText><GText tone="muted">{story.owner.username ? '@' + story.owner.username : 'Active story'}</GText></View>{story.media?.kind === 'image' && story.media.url ? <Image source={{ uri: url(story.media.url) }} style={{ width: 45, height: 45, borderRadius: 8 }}/> : <Ionicons name="play-circle-outline" size={30} color={colors.primary}/>}</Pressable>)}
    {nextOffset !== null && search.trim() && !loading && !error ? <Pressable accessibilityLabel="Show more story search results" onPress={() => void loadMore()} style={{ alignSelf: 'center', padding: 12 }}>{loadingMore ? <AppSpinner color={colors.primary}/> : <GText weight="bold">Show more stories</GText>}</Pressable> : null}
  </View></Member></Page>;
}
