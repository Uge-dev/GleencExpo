import { AppSpinner } from '@/features/experience/app-spinner';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GText } from '@/components/gleenc/text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { api } from '@/services/api';
import { getApiErrorMessage } from '@/services/api-client';

const audiences = [
  ['everyone', 'Everyone', 'Anyone on Gleenc can see your story.'],
  ['followers', 'Followers only', 'Only accounts following you can see it.'],
  ['followers_contacts', 'Followers and contacts', 'Followers and matched contacts can see it.'],
  ['contacts', 'Contacts only', 'Only matched contacts can see it.'],
  ['close_friends', 'Close friends', 'Only people you choose below can see it.'],
] as const;

export default function StorySettings() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const [audience, setAudience] = useState('everyone');
  const [allowReshare, setAllowReshare] = useState(true);
  const [closeFriends, setCloseFriends] = useState<string[]>([]);
  const [hiddenUsers, setHiddenUsers] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useFocusEffect(useCallback(() => { let active = true; void api.storySettings.get().then(settings => {
    if (!active) return;
    setAudience(settings.audience); setAllowReshare(settings.allowReshare);
    setCloseFriends(settings.closeFriends || []); setHiddenUsers(settings.hiddenUsers || []);
  }).catch(error => { if (active) setError(getApiErrorMessage(error)); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, []));
  async function save() {
    if (saving) return;
    setSaving(true); setError('');
    try { await api.storySettings.save({ audience, allowReshare, closeFriends, hiddenUsers }); router.back(); }
    catch (cause) { setError(getApiErrorMessage(cause)); }
    finally { setSaving(false); }
  }
  async function openPeople(list: 'hidden' | 'close') {
    try {
      await api.storySettings.save({ audience, allowReshare, closeFriends, hiddenUsers });
      router.push({ pathname: '/story-privacy-people', params: { list } });
    } catch (cause) { setError(getApiErrorMessage(cause)); }
  }
  return <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: colors.background }}><View style={{ flexDirection: 'row', alignItems: 'center', padding: 12 }}><Pressable onPress={() => router.back()} accessibilityLabel="Back" style={{ width: 44, height: 44, justifyContent: 'center' }}><Ionicons name="arrow-back" size={24} color={colors.text}/></Pressable><GText weight="bold" style={{ fontSize: 21 }}>Story privacy</GText></View>
    {loading ? <AppSpinner color={colors.primary}/> : <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, gap: 16, paddingBottom: 36 }}>
      <GText tone="muted">These choices apply to new stories and to stories still visible. Hidden accounts never see your story.</GText>
      {audiences.map(([value, title, detail]) => <Pressable key={value} onPress={() => setAudience(value)} accessibilityRole="radio" accessibilityState={{ checked: audience === value }} style={{ padding: 15, borderRadius: 14, borderWidth: 1, borderColor: audience === value ? colors.primary : colors.border, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', gap: 12 }}><Ionicons name={audience === value ? 'radio-button-on' : 'radio-button-off'} color={audience === value ? colors.primary : colors.textMuted} size={22}/><View style={{ flex: 1 }}><GText weight="bold">{title}</GText><GText tone="muted" style={{ fontSize: 12, marginTop: 3 }}>{detail}</GText></View></Pressable>)}
      <Pressable onPress={() => setAllowReshare(value => !value)} style={{ padding: 15, borderRadius: 14, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', gap: 12 }}><Ionicons name={allowReshare ? 'checkbox' : 'square-outline'} size={23} color={colors.primary}/><GText weight="bold">Allow people to reshare my stories</GText></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Choose close friends" onPress={() => void openPeople('close')} style={{ backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.border, padding: 15, flexDirection: 'row', alignItems: 'center', gap: 11 }}><Ionicons name="people-outline" size={24} color={colors.primary}/><View style={{ flex: 1 }}><GText weight="bold">Close friends</GText><GText tone="muted">{closeFriends.length} selected</GText></View><Ionicons name="chevron-forward" size={18} color={colors.textMuted}/></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Choose people who cannot see your story" onPress={() => void openPeople('hidden')} style={{ backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.border, padding: 15, flexDirection: 'row', alignItems: 'center', gap: 11 }}><Ionicons name="eye-off-outline" size={24} color={colors.primary}/><View style={{ flex: 1 }}><GText weight="bold">Hide story from</GText><GText tone="muted">{hiddenUsers.length} selected · always hidden</GText></View><Ionicons name="chevron-forward" size={18} color={colors.textMuted}/></Pressable>
      {error ? <GText style={{ color: colors.error }}>{error}</GText> : null}<Pressable onPress={() => void save()} disabled={saving} style={{ minHeight: 50, borderRadius: 13, backgroundColor: colors.primary, justifyContent: 'center', alignItems: 'center', opacity: saving ? .5 : 1 }}><GText tone="white" weight="bold">{saving ? 'Saving…' : 'Save story privacy'}</GText></Pressable>
    </ScrollView>}
  </SafeAreaView>;
}
