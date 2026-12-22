import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '@/hooks/use-auth';
import { useAppTheme } from '@/hooks/use-app-theme';
import { api } from '@/services/api';
import { useLive, useServerQuery, rows } from '@/features/live/state';
import { Page, Member, Avatar, GText } from '@/features/live/ui';
import { AppSpinner } from '@/features/experience/app-spinner';

export default function NewMessage() {
  const { user } = useAuth();
  const { colors } = useAppTheme();
  const live = useLive();
  const router = useRouter();
  const [group, setGroup] = useState<'followers' | 'contacts'>('followers');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [opening, setOpening] = useState('');
  const query = useServerQuery(() => api.people.connections(user?.id || '', { mode: group, search: search.trim(), limit: 50, offset }), `message-people:${user?.id}:${group}:${search}:${offset}`, !!user);
  async function open(person: any) {
    if (opening) return;
    setOpening(person.id);
    try {
      const conversation = await live.perform(() => api.chat.open(person.id));
      if (conversation) router.replace({ pathname: '/chat', params: { id: conversation.id, userId: person.id } });
    } finally { setOpening(''); }
  }
  return <Page title="New message"><Member><View style={{ gap: 14 }}>
    <View style={{ flexDirection: 'row', gap: 9 }}>{(['followers', 'contacts'] as const).map(value => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: group === value }} onPress={() => { setGroup(value); setOffset(0); }} style={{ paddingHorizontal: 17, minHeight: 42, borderRadius: 22, backgroundColor: group === value ? colors.primary : colors.surfaceSecondary, justifyContent: 'center' }}><GText weight="bold" style={{ color: group === value ? '#fff' : colors.text }}>{value === 'followers' ? 'Followers' : 'Contacts'}</GText></Pressable>)}</View>
    <View style={{ backgroundColor: colors.surfaceSecondary, borderRadius: 14, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 13, gap: 8 }}><Ionicons name="search-outline" size={21} color={colors.textMuted}/><TextInput accessibilityLabel={`Search ${group} to message`} value={search} onChangeText={value => { setSearch(value); setOffset(0); }} placeholder={`Search ${group}…`} placeholderTextColor={colors.textMuted} style={{ height: 48, flex: 1, color: colors.text }}/></View>
    {query.loading ? <AppSpinner color={colors.primary}/> : query.error ? <GText style={{ color: colors.error }}>{query.error}</GText> : !rows(query.data?.people).length ? <GText tone="muted">{group === 'contacts' ? 'No matched contacts yet. Sync contacts from Your Activity to find people on Gleenc.' : 'No followers match this search yet.'}</GText> : rows(query.data?.people).map(person => <Pressable key={person.id} accessibilityLabel={`Message ${person.name}`} disabled={!!opening} onPress={() => void open(person)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 65, borderBottomWidth: 1, borderBottomColor: colors.border }}><Avatar uri={person.avatarUrl} name={person.name} size={46}/><View style={{ flex: 1 }}><GText weight="bold">{person.name}</GText><GText tone="muted">@{person.username}</GText></View>{opening === person.id ? <AppSpinner color={colors.primary}/> : <Ionicons name="chatbubble-ellipses-outline" size={22} color={colors.primary}/>}</Pressable>)}
    {(query.data?.total || 0) > offset + 50 ? <Pressable accessibilityLabel="More people" onPress={() => setOffset(value => value + 50)} style={{ alignSelf: 'center', padding: 12 }}><GText weight="bold">More people</GText></Pressable> : null}
  </View></Member></Page>;
}
