import { useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuth } from '@/hooks/use-auth';
import { useAppTheme } from '@/hooks/use-app-theme';
import { api } from '@/services/api';
import { getApiErrorMessage } from '@/services/api-client';
import { useServerQuery, rows } from '@/features/live/state';
import { Page, Member, Avatar, GText } from '@/features/live/ui';
import { AppSpinner } from '@/features/experience/app-spinner';

export default function StoryPrivacyPeople() {
  const { list } = useLocalSearchParams<{ list?: string }>();
  const kind = list === 'close' ? 'close' : 'hidden';
  const { user } = useAuth();
  const router = useRouter();
  const { colors } = useAppTheme();
  const [group, setGroup] = useState<'followers' | 'contacts' | 'selected'>('followers');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [settings, setSettings] = useState<Awaited<ReturnType<typeof api.storySettings.get>> | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { let active = true; void api.storySettings.get().then(value => { if (active) { setSettings(value); setChosen(kind === 'hidden' ? value.hiddenUsers || [] : value.closeFriends || []); } }).catch(cause => { if (active) setError(getApiErrorMessage(cause)); }); return () => { active = false; }; }, [kind]);
  const mode = group === 'selected' ? kind === 'hidden' ? 'hidden' : 'close_friends' : group;
  const people = useServerQuery(() => api.people.connections(user?.id || '', { mode, search: search.trim(), limit: 50, offset }), `story-people:${user?.id}:${mode}:${search}:${offset}`, !!user && !!settings);
  async function save() {
    if (!settings || saving) return;
    setSaving(true); setError('');
    try {
      await api.storySettings.save({ audience: settings.audience, allowReshare: settings.allowReshare, closeFriends: kind === 'close' ? chosen : settings.closeFriends, hiddenUsers: kind === 'hidden' ? chosen : settings.hiddenUsers });
      router.back();
    } catch (cause) { setError(getApiErrorMessage(cause)); }
    finally { setSaving(false); }
  }
  return <Page title=""><Member><View style={{ gap: 15 }}>
    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{(['followers', 'contacts', 'selected'] as const).map(value => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: group === value }} onPress={() => { setGroup(value); setOffset(0); }} style={{ minHeight: 40, paddingHorizontal: 13, borderRadius: 20, justifyContent: 'center', backgroundColor: group === value ? colors.primary : colors.surfaceSecondary }}><GText weight="bold" style={{ color: group === value ? '#fff' : colors.text }}>{value === 'followers' ? 'Followers' : value === 'contacts' ? 'Contacts' : `Selected (${chosen.length})`}</GText></Pressable>)}</View>
    <View style={{ backgroundColor: colors.surfaceSecondary, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 13 }}><Ionicons name="search-outline" size={20} color={colors.textMuted}/><TextInput accessibilityLabel="Search people for story privacy" value={search} onChangeText={value => { setSearch(value); setOffset(0); }} placeholder="Search name or username" placeholderTextColor={colors.textMuted} style={{ height: 48, flex: 1, color: colors.text }}/></View>
    {!settings || people.loading ? <AppSpinner color={colors.primary}/> : people.error ? <GText style={{ color: colors.error }}>{people.error}</GText> : !rows(people.data?.people).length ? <GText tone="muted">{group === 'contacts' ? 'No matched contacts yet.' : 'No accounts in this list.'}</GText> : rows(people.data?.people).map(person => <Pressable key={person.id} accessibilityRole="checkbox" accessibilityState={{ checked: chosen.includes(person.id) }} accessibilityLabel={`${chosen.includes(person.id) ? 'Remove' : 'Select'} ${person.name}`} onPress={() => setChosen(current => current.includes(person.id) ? current.filter(id => id !== person.id) : current.length < 500 ? [...current, person.id] : current)} style={{ flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 62, borderBottomWidth: 1, borderBottomColor: colors.border }}><Avatar uri={person.avatarUrl} name={person.name} size={43}/><View style={{ flex: 1 }}><GText weight="bold">{person.name}</GText><GText tone="muted">@{person.username}</GText></View><Ionicons name={chosen.includes(person.id) ? 'checkbox' : 'square-outline'} size={25} color={colors.primary}/></Pressable>)}
    {(people.data?.total || 0) > offset + 50 ? <Pressable accessibilityLabel="More people" onPress={() => setOffset(value => value + 50)} style={{ alignSelf: 'center', padding: 10 }}><GText weight="bold">More people</GText></Pressable> : null}
    {error ? <GText style={{ color: colors.error }}>{error}</GText> : null}
    <Pressable accessibilityLabel="Save selected people" disabled={!settings || saving} onPress={() => void save()} style={{ minHeight: 50, backgroundColor: colors.primary, opacity: !settings || saving ? .5 : 1, borderRadius: 13, alignItems: 'center', justifyContent: 'center' }}><GText tone="white" weight="bold">{saving ? 'Saving…' : `Save ${chosen.length} selected`}</GText></Pressable>
  </View></Member></Page>;
}
