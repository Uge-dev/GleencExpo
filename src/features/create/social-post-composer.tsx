import { AppSpinner } from '@/features/experience/app-spinner';
import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StickerPicker } from '@/features/chat/sticker-picker';
import { GText } from '@/components/gleenc/text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAuth } from '@/hooks/use-auth';
import { useLive, useServerQuery, rows } from '@/features/live/state';
import { api } from '@/services/api';
import { pickLibrary } from '@/features/media/picker';
import { uploadFile } from '@/features/live/media';
import { VideoSurface } from '@/features/feed/video-surface';
import { Action } from './controls';
import { ScheduleControl } from './schedule-control';
import { AppConfig } from '@/constants/config';

type Media = { id: string; kind: 'image' | 'video'; uri: string };
function safeTags(value: string) { return [...new Set(value.split(/\s+/).map(item => item.trim()).filter(item => /^#[\w-]{1,50}$/.test(item)))].slice(0, 30); }

export function SocialPostComposer({ close, initial }: { close: () => void; initial?: any }) {
  const { user } = useAuth();
  const live = useLive();
  const { colors } = useAppTheme();
  const followers = useServerQuery(() => api.people.connections(user?.id || '', { kind: 'followers', limit: 100 }), 'social-followers', !!user);
  const [caption, setCaption] = useState<string>(initial?.caption || '');
  const [stage, setStage] = useState<'choose' | 'compose'>(initial ? 'compose' : 'choose');
  const firstPicker = useRef(false);
  const requestKey = useRef(`social_${Date.now()}_${Math.random().toString(36).slice(2)}`);
  const [scheduledAt, setScheduledAt] = useState<number | undefined>(initial?.publishAt ? Date.parse(initial.publishAt) : undefined);
  const [collabOpen, setCollabOpen] = useState(false);
  const [collabSearch, setCollabSearch] = useState('');
  const [stickersOpen, setStickersOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [media, setMedia] = useState<Media[]>(() => rows(initial?.media).map((item: any) => ({ id: item.id, kind: item.kind, uri: /^https?:\/\//.test(item.url) ? item.url : AppConfig.sharedApiBaseUrl.replace(/\/api\/v2$/, '') + item.url })));
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [collaborators, setCollaborators] = useState<string[]>(() => rows(initial?.collaborators).map((person: any) => person.id));
  const [mentions, setMentions] = useState<string[]>(() => Array.isArray(initial?.mentions) ? initial.mentions.filter((value: unknown): value is string => typeof value === 'string') : []);
  const [mentionUsers, setMentionUsers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const people = rows(followers.data?.people);
  const mentionMatch = caption.slice(0, cursor).match(/(?:^|\s)@([\w-]*)$/);
  const mentionSearch = mentionMatch?.[1] || '';
  const mentionResults = useServerQuery(() => api.people.connections(user?.id || '', { kind: 'followers', search: mentionSearch, limit: 20 }), 'mention-followers:' + user?.id + ':' + mentionSearch, !!user && !!mentionMatch);
  const suggestions = rows(mentionResults.data?.people);
  const allPeople = useServerQuery(() => api.search({ q: collabSearch.trim(), limit: 25 }), 'collab-search:' + collabSearch, !!user && collabOpen && collabSearch.trim().length >= 2);
  const followerSearch = useServerQuery(() => api.people.connections(user?.id || '', { kind: 'followers', search: collabSearch, limit: 100 }), 'collab-followers:' + collabSearch, !!user && collabOpen);
  const matchingFollowers = rows(followerSearch.data?.people);
  const outsideFollowers = rows(allPeople.data?.people).filter(person => person.id !== user?.id && !matchingFollowers.some(follower => follower.id === person.id));
  useEffect(() => { if (firstPicker.current || initial) return; firstPicker.current = true; void addMedia(); }, []);
  function insertMention(person: any) {
    if (!mentionMatch) return;
    const username = String(person.username || '').trim();
    if (!username) return;
    const start = cursor - mentionMatch[0].length + (mentionMatch[0].startsWith('@') ? 0 : 1);
    const updated = caption.slice(0, start) + '@' + username + ' ' + caption.slice(cursor);
    setCaption(updated); setCursor(start + username.length + 2);
    setMentions(current => [...new Set([...current, person.id])].slice(0, 30));
    setMentionUsers(current => ({ ...current, [person.id]: username }));
  }
  async function addMedia() {
    if (busy) return;
    setBusy(true);
    try {
      const selected = await pickLibrary('mixed', 10 - media.length, undefined, 'social');
      const videoCount = media.filter(item => item.kind === 'video').length + selected.filter(item => item.type === 'video' || /^video\//.test(item.mimeType || '')).length;
      if (videoCount > 1) throw new Error('Choose up to one video per social post. You can add images alongside it.');
      const next: Media[] = [];
      for (const item of selected as any[]) {
        const kind: 'image' | 'video' = item.type === 'video' || /^video\//.test(item.mimeType || '') ? 'video' : 'image';
        const uploaded = await uploadFile(item.uri, item.fileName || (kind === 'video' ? 'post.mp4' : 'post.jpg'), item.mimeType || (kind === 'video' ? 'video/mp4' : 'image/jpeg'), kind, 'social');
        next.push({ id: uploaded.id, kind, uri: item.uri });
      }
      if (next.length) { setSelectedIndex(media.length); setMedia(current => [...current, ...next].slice(0, 10)); setStage('compose'); }
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not upload media. Please try again.');
    } finally { setBusy(false); }
  }
  async function publish() {
    if (!caption.trim() && !media.length) return;
    setBusy(true);
    try {
      const activeMentions = mentions.filter(id => !mentionUsers[id] || caption.includes('@' + mentionUsers[id]));
      const input = { caption: caption.trim(), hashtags: safeTags((caption.match(/#[\w-]{1,50}/g) || []).join(' ')), mentions: activeMentions, collaborators, mediaIds: media.map(item => item.id), ...(scheduledAt ? { publishAt: new Date(scheduledAt).toISOString() } : {}), ...(!initial ? { clientRequestKey: requestKey.current } : {}) };
      const created = await live.perform(() => initial ? api.social.editScheduled(initial.id, { ...input, publishAt: new Date(scheduledAt || Date.now()).toISOString() }) : api.social.create(input));
      if (created) close();
      else setNotice('Could not publish the post. Please try again.');
    } finally { setBusy(false); }
  }
  if (stage === 'choose') return <View style={styles.stack}><View style={styles.heading}><GText weight="bold" style={{ fontSize: 22 }}>Choose post media</GText><Pressable accessibilityLabel="Close social composer" onPress={close}><Ionicons name="close" size={24} color={colors.text}/></Pressable></View><GText tone="muted">Choose photos or videos together. You can also write a text-only post.</GText><Action title={busy ? 'Preparing media…' : 'Choose photos or videos'} icon="images-outline" disabled={busy} onPress={() => void addMedia()}/><Action title="Write text only" secondary onPress={() => setStage('compose')}/>{notice ? <GText accessibilityRole="alert" style={{ color: colors.error }}>{notice}</GText> : null}</View>;
  return <View style={styles.stack}>
    <View style={styles.heading}><GText weight="bold" style={{ fontSize: 22 }}>Create social post</GText><Pressable accessibilityLabel="Close social composer" onPress={close}><Ionicons name="close" size={24} color={colors.text}/></Pressable></View>
    <Pressable accessibilityRole="button" accessibilityLabel="Add photos or video" disabled={busy || media.length >= 10} onPress={() => void addMedia()} style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, opacity: busy || media.length >= 10 ? .5 : 1 }}><Ionicons name="add" size={29} color="#fff"/></Pressable>
    {media[selectedIndex] ? <><View style={{ height: 250, borderRadius: 15, overflow: 'hidden', backgroundColor: colors.surfaceSecondary }}>{media[selectedIndex].kind === 'image' ? <Image source={{ uri: media[selectedIndex].uri }} resizeMode="contain" style={StyleSheet.absoluteFill}/> : <VideoSurface uri={media[selectedIndex].uri} poster="" active muted paused fit="contain"/>}</View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{media.map((item, index) => <Pressable key={item.id} accessibilityLabel={`Preview media ${index + 1}`} onPress={() => setSelectedIndex(index)} style={[styles.thumb, { borderWidth: 2, borderColor: selectedIndex === index ? colors.primary : colors.border, backgroundColor: colors.surfaceSecondary }]}>{item.kind === 'image' ? <Image source={{ uri: item.uri }} resizeMode="cover" style={StyleSheet.absoluteFill}/> : <Ionicons name="videocam" size={24} color={colors.text}/>}<Pressable accessibilityLabel={`Remove media ${index + 1}`} onPress={() => { setMedia(items => items.filter((_, itemIndex) => itemIndex !== index)); setSelectedIndex(value => Math.max(0, index <= value ? value - 1 : value)); }} style={styles.remove}><Ionicons name="close" size={14} color="#fff"/></Pressable></Pressable>)}</ScrollView></> : null}
    <TextInput accessibilityLabel="Write your social post" value={caption} onChangeText={value => { setCaption(value); setCursor(value.length); }} onSelectionChange={event => setCursor(event.nativeEvent.selection.end)} maxLength={2000} multiline placeholder="Write a thought… Use @ for followers and # for hashtags." placeholderTextColor={colors.textMuted} style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceSecondary, borderColor: colors.border }]}/>
    <Pressable accessibilityLabel="Choose a sticker for your post" onPress={() => setStickersOpen(value => !value)} style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, padding: 7 }}><Ionicons name="happy-outline" size={22} color={colors.primary}/><GText tone="muted">Stickers</GText></Pressable>
    {stickersOpen ? <StickerPicker onPick={sticker => { const position = Math.min(cursor, caption.length); setCaption(value => (value.slice(0, position) + sticker + value.slice(position)).slice(0, 2000)); setCursor(position + sticker.length); }} onClose={() => setStickersOpen(false)}/> : null}
    {mentionMatch ? <View style={{ borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: 6, gap: 2 }}>{suggestions.length ? suggestions.map(person => <Pressable key={person.id} accessibilityLabel={`Mention ${person.name}`} onPress={() => insertMention(person)} style={{ minHeight: 43, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 10 }}><Ionicons name="at" size={17} color={colors.primary}/><GText weight="bold">{person.name}</GText><GText tone="muted">@{person.username}</GText></Pressable>) : <GText tone="muted" style={{ padding: 10 }}>{mentionResults.loading ? 'Finding followers…' : 'No matching followers'}</GText>}</View> : null}
    <Pressable accessibilityRole="button" accessibilityLabel="Add collaborators" onPress={() => setCollabOpen(value => !value)} style={{ minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 9, padding: 10, borderRadius: 12, backgroundColor: colors.surfaceSecondary }}><Ionicons name="people-outline" size={21} color={colors.primary}/><GText weight="bold" style={{ flex: 1 }}>Add collaborators{collaborators.length ? ` (${collaborators.length})` : ''}</GText><Ionicons name={collabOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.text}/></Pressable>
    {collabOpen ? <View style={{ gap: 8 }}><TextInput accessibilityLabel="Search collaborators" value={collabSearch} onChangeText={setCollabSearch} placeholder="Search followers or other members" placeholderTextColor={colors.textMuted} style={[styles.single, { color: colors.text, borderColor: colors.border, backgroundColor: colors.surfaceSecondary }]}/>{matchingFollowers.map(person => <Pressable key={person.id} onPress={() => setCollaborators(value => value.includes(person.id) ? value.filter(id => id !== person.id) : [...value, person.id])} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 43, gap: 9 }}><Ionicons name={collaborators.includes(person.id) ? 'checkbox' : 'square-outline'} size={22} color={colors.primary}/><GText>{person.name} @{person.username}</GText></Pressable>)}{outsideFollowers.map(person => <Pressable key={person.id} onPress={() => void api.people.inviteCollaborator(person.id).then(() => setNotice('Invite sent. They can follow you to collaborate.')).catch(error => setNotice(String(error)))} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 43, gap: 9 }}><Ionicons name="person-add-outline" size={22} color={colors.primary}/><GText style={{ flex: 1 }}>{person.name} @{person.username}</GText><GText tone="muted">Invite</GText></Pressable>)}</View> : null}
    <ScheduleControl value={scheduledAt} onChange={setScheduledAt}/>{busy ? <AppSpinner color={colors.text}/> : null}{notice ? <GText accessibilityRole="alert" style={{ color: colors.error, fontSize: 12 }}>{notice}</GText> : null}<Action title={initial ? 'Save scheduled changes' : scheduledAt ? "Schedule social post" : "Publish social post"} disabled={busy || (!caption.trim() && !media.length) || (!!initial && !scheduledAt)} onPress={() => void publish()}/></View>;
}
const styles = StyleSheet.create({ stack: { gap: 14 }, heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, input: { minHeight: 130, borderWidth: 1, borderRadius: 14, padding: 13, textAlignVertical: 'top' }, single: { minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 13 }, row: { flexDirection: 'row', gap: 10 }, thumb: { width: 72, height: 72, borderRadius: 11, overflow: 'hidden', backgroundColor: '#222', alignItems: 'center', justifyContent: 'center' }, remove: { position: 'absolute', top: 5, right: 5, backgroundColor: '#0009', borderRadius: 12, padding: 3 }, pill: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18 }, note: { fontSize: 11 } });
