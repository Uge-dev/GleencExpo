import { AppSpinner } from '@/features/experience/app-spinner';
import { showDialog } from '@/features/experience/app-dialog';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StatusBar, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { GText } from '@/components/gleenc/text';
import { AppConfig } from '@/constants/config';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAuth } from '@/hooks/use-auth';
import { getApiErrorMessage } from '@/services/api-client';
import { api } from '@/services/api';
import { uploadFile } from '@/features/live/media';
import { pickLibrary } from '@/features/media/picker';
import { useLive, useServerQuery, rows } from '@/features/live/state';
import { VideoSurface } from '@/features/feed/video-surface';
import { postedAgo } from '@/features/feed/posted-ago';
import { StickerPicker } from '@/features/chat/sticker-picker';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { chooseStoryClip, firstStoryClip, trimStoryClip } from './story-video';

type Story = {
  id: string;
  owner: { id: string; name: string; avatarUrl?: string | null };
  media?: { kind: 'image' | 'video'; url: string } | null;
  caption?: string;
  createdAt: string;
  expiresAt: string;
  liked: boolean;
  likeCount: number;
  allowReshare: boolean;
  viewCount?: number;
  viewed?: boolean;
  reshared?: boolean;
  isReshare?: boolean;
};
type Draft = { id: string; kind: 'image' | 'video'; url: string; originalUrl?: string; durationMs?: number; startMs?: number; endMs?: number; appliedStartMs?: number; appliedEndMs?: number; caption: string; fileName: string; mimeType: string };
let storyPreviewCache: { viewerId: string; stories: Story[] } = { viewerId: '', stories: [] };
export function primeStoryPreviewCache(viewerId: string, stories: unknown[]) {
  storyPreviewCache = { viewerId, stories: stories as Story[] };
}

function ago(value: string) { return postedAgo(value); }

function mediaUrl(value: unknown) {
  const source = String(value || '');
  if (!source) return '';
  if (/^https?:\/\//i.test(source)) return source;
  return AppConfig.sharedApiBaseUrl.replace(/\/api\/v2$/, '') + (source.startsWith('/') ? source : '/' + source);
}

function StoryTile({ story, label, add, unseen = false, open }: { story?: Story; label: string; add?: () => void; unseen?: boolean; open: () => void }) {
  const { colors } = useAppTheme();
  const image = story?.media?.kind === 'image' ? mediaUrl(story.media.url) : '';
  return <View style={styles.tile}>
    <Pressable accessibilityRole="button" accessibilityLabel={story ? `View ${label} stories` : 'Add your story'} onPress={story ? open : add} style={[styles.circle, { borderColor: unseen ? colors.primary : colors.border, backgroundColor: colors.surfaceSecondary }]}>
      {image ? <Image source={{ uri: image }} style={styles.circleImage} /> : story?.media?.kind === 'video' ? <View style={styles.videoTile}><VideoSurface uri={mediaUrl(story.media.url)} poster="" active muted paused loop={false}/></View> : <Ionicons name={add ? 'add' : 'person-outline'} size={32} color={colors.primary}/>}
    </Pressable>
    {add ? <Pressable accessibilityRole="button" accessibilityLabel="Add another story" onPress={add} style={[styles.plus, { backgroundColor: colors.primary }]}><Ionicons name="add" size={16} color="#fff"/></Pressable> : null}
    <GText numberOfLines={1} weight="bold" style={styles.tileLabel}>{label}</GText>
  </View>;
}

export function StoryTray({ standalone = false }: { standalone?: boolean } = {}) {
  const { storyOwnerId, storyId } = useLocalSearchParams<{ storyOwnerId?: string; storyId?: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { colors } = useAppTheme();
  const live = useLive();
  const { width } = useWindowDimensions();
  const query = useServerQuery(() => api.stories.list({ limit: 100 }), 'stories-tray', !!user);
  const [allStories, setAllStories] = useState<Story[]>(() => storyPreviewCache.viewerId === user?.id ? storyPreviewCache.stories : []);
  const [compose, setCompose] = useState(false);
  const [composeSource, setComposeSource] = useState<Story | null>(null);
  const [captionSelection, setCaptionSelection] = useState({ start: 0, end: 0 });
  const [previewPaused, setPreviewPaused] = useState(false);
  const [trimWidth, setTrimWidth] = useState(1);
  const trimHandle = useRef<'start' | 'end'>('end');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [draftIndex, setDraftIndex] = useState(0);
  const [sending, setSending] = useState(false);
  const [picking, setPicking] = useState(false);
  const [composeError, setComposeError] = useState('');
  const [viewerOwner, setViewerOwner] = useState('');
  const [index, setIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [reply, setReply] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);
  const [viewerError, setViewerError] = useState('');
  const [viewerNotice, setViewerNotice] = useState('');
  const [viewersOpen, setViewersOpen] = useState(false);
  const [viewers, setViewers] = useState<any[]>([]);
  const [profileSheet, setProfileSheet] = useState(false);
  const [profileExpanded, setProfileExpanded] = useState(false);
  const profile = useServerQuery(() => api.people.get(viewerOwner), 'story-person:' + viewerOwner, !!viewerOwner && profileSheet);
  const swipeFrom = useRef<{ x: number; y: number } | null>(null);
  const requestedStory = useRef('');
  const viewerOpen = useRef(false);
  const pendingReshareComposer = useRef(false);
  const bars = useRef<ScrollView>(null);
  const pressAt = useRef(0);
  useEffect(() => { setAllStories(storyPreviewCache.viewerId === user?.id ? storyPreviewCache.stories : []); }, [user?.id]);
  useEffect(() => {
    if (!standalone || !storyOwnerId || !user) return;
    let active = true;
    void api.stories.list({ ownerId: storyOwnerId, limit: 100 }).then(result => {
      if (!active) return;
      setAllStories(previous => [...new Map([...previous, ...(rows(result.stories) as Story[])].map(item => [item.id, item] as const)).values()]);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [standalone, storyOwnerId, user?.id]);

  useEffect(() => {
    if (!query.data) return;
    let cancelled = false;
    const first = rows(query.data?.stories) as Story[];
    storyPreviewCache = { viewerId: user?.id || '', stories: first };
    setAllStories(first);
    void (async () => {
      let offset = query.data?.nextOffset;
      while (!cancelled && typeof offset === 'number') {
        try {
          const page = await api.stories.list({ limit: 100, offset });
          if (cancelled) return;
          setAllStories(previous => { const merged = [...new Map([...previous, ...(page.stories as Story[])].map(item => [item.id, item])).values()]; storyPreviewCache = { viewerId: user?.id || '', stories: merged }; return merged; });
          if (page.nextOffset === null || page.nextOffset <= offset) return;
          offset = page.nextOffset;
        } catch { return; }
      }
    })();
    return () => { cancelled = true; };
  }, [query.data]);

  useEffect(() => {
    if (!user?.phoneVerified) return;
    void (async () => {
      try {
        if (!requireOptionalNativeModule('ExpoContacts')) return;
        const Contacts = require('expo-contacts/legacy') as typeof import('expo-contacts/legacy');
        const permission = await Contacts.requestPermissionsAsync();
        if (!permission.granted) return;
        const result = await Contacts.getContactsAsync({ fields: [Contacts.Fields.PhoneNumbers] });
        const phones = result.data.flatMap(contact => (contact.phoneNumbers || []).map(phone => phone.number || '')).filter(Boolean);
        if (phones.length) await api.contacts.sync(phones);
      } catch { /* Contacts are optional for stories. */ }
    })();
  }, [user?.id, user?.phoneVerified]);

  const groups = useMemo(() => {
    const ordered = [...allStories].filter(story => story?.owner?.id && Date.parse(story.expiresAt) > Date.now()).sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id.localeCompare(b.id));
    const map = new Map<string, Story[]>();
    for (const story of ordered) map.set(story.owner.id, [...(map.get(story.owner.id) || []), story]);
    return map;
  }, [allStories]);
  useFocusEffect(useCallback(() => {
    requestedStory.current = '';
    return () => { viewerOpen.current = false; };
  }, []));
  useEffect(() => {
    const target = storyId ? [...groups.entries()].find(([, items]) => items.some(item => item.id === storyId)) : storyOwnerId ? [storyOwnerId, groups.get(storyOwnerId)] as const : null;
    const key = storyId || storyOwnerId;
    if (standalone && key && requestedStory.current !== key && target?.[1]?.length) {
      const [ownerId, items] = target;
      requestedStory.current = key; viewerOpen.current = true; setViewerOwner(ownerId);
      setIndex(storyId ? items.findIndex(item => item.id === storyId) : Math.max(0, items.findIndex(item => !item.viewed)));
      setProgress(0);
    }
  }, [storyOwnerId, storyId, groups, standalone]);
  const sequence = groups.get(viewerOwner) || [];
  const current = sequence[index];
  const owner = current?.owner;
  const activeDraft = drafts[draftIndex];
  const barWidth = Math.max(13, Math.floor((width - 40) / Math.min(sequence.length || 1, 12)) - 5);

  const closeViewer = useCallback(() => {
    viewerOpen.current = false;
    setViewerOwner(''); setIndex(0); setProgress(0); setPaused(false); setReply(''); setExpanded(false); setViewerError(''); setViewerNotice(''); setProfileSheet(false);
    if (standalone) router.canGoBack() ? router.back() : router.replace('/home');
  }, [standalone, router]);
  const advance = useCallback(() => {
    if (!viewerOpen.current || !viewerOwner) return;
    if (index + 1 < sequence.length) { setIndex(index + 1); return; }
    if (standalone) { closeViewer(); return; }
    const owners = [...groups.keys()].filter(key => key !== user?.id);
    const next = owners[owners.indexOf(viewerOwner) + 1];
    if (next && viewerOwner !== user?.id) { setViewerOwner(next); setIndex(0); }
    else closeViewer();
  }, [index, sequence.length, groups, viewerOwner, user?.id, closeViewer, standalone]);
  const previous = useCallback(() => {
    if (index > 0) setIndex(index - 1);
    else setProgress(0);
  }, [index]);
  const open = (id: string) => { viewerOpen.current = true; setViewerOwner(id); setIndex(Math.max(0, (groups.get(id) || []).findIndex(story => !story.viewed))); setProgress(0); setPaused(false); };

  useEffect(() => { setProgress(0); setExpanded(false); setReply(''); setViewerError(''); }, [current?.id]);
  useEffect(() => { if (current?.id && user?.id) void api.stories.view(current.id).then(result => { setAllStories(items => items.map(item => item.id === current.id ? { ...item, viewed: true, ...(viewerOwner === user.id ? { viewCount: result.views } : {}) } : item)); }).catch(() => undefined); }, [current?.id, user?.id, viewerOwner]);
  useEffect(() => {
    if (!current || current.media?.kind !== 'image' || paused || expanded) return;
    const began = Date.now() - progress * 5000;
    const timer = setInterval(() => setProgress(() => {
      const value = Math.min(1, (Date.now() - began) / 5000);
      if (value >= 1) { clearInterval(timer); setTimeout(advance, 0); }
      return value;
    }), 16);
    return () => clearInterval(timer);
  }, [current?.id, current?.media?.kind, paused, expanded, advance]);
  useEffect(() => { bars.current?.scrollTo({ x: Math.max(0, index * (barWidth + 5) - width / 3), animated: true }); }, [index, barWidth, width, viewerOwner]);

  async function choose() {
    if (picking || sending) return;
    setPicking(true); setComposeError('');
    try {
      const selected = await pickLibrary('mixed', 1, undefined, 'story');
      const item = selected[0];
      if (!item) return;
      const kind: 'image' | 'video' = item.type === 'video' || /^video\//.test(item.mimeType || '') ? 'video' : 'image';
      const originalUrl = item.uri;
      const url = kind === 'video' && (item.duration || 0) > 90_000 ? await firstStoryClip(originalUrl) : kind === 'video' && !item.duration ? await chooseStoryClip(originalUrl) : originalUrl;
      if (!url) return;
      setComposeSource(null);
      setDrafts([{ id: String(Date.now()), kind, url, originalUrl: kind === 'video' ? originalUrl : undefined, durationMs: item.duration || undefined, startMs: 0, endMs: kind === 'video' ? Math.min(item.duration || 90_000, 90_000) : undefined, appliedStartMs: 0, appliedEndMs: kind === 'video' ? Math.min(item.duration || 90_000, 90_000) : undefined, caption: '', fileName: kind === 'video' ? 'story.mp4' : item.fileName || 'story.jpg', mimeType: kind === 'video' ? 'video/mp4' : item.mimeType || 'image/jpeg' }]);
      setDraftIndex(0); setPreviewPaused(false); setEmojiOpen(false); setCompose(true);
    } catch (error) { showDialog('Could not select story', getApiErrorMessage(error)); }
    finally { setPicking(false); }
  }
  async function changeClip() {
    const draft = drafts[0];
    if (!draft?.originalUrl) return;
    try {
      setPicking(true);
      const output = draft.durationMs ? await trimStoryClip(draft.originalUrl, draft.startMs || 0, draft.endMs || Math.min(draft.durationMs, 90_000)) : await chooseStoryClip(draft.originalUrl);
      if (output) { setDrafts(items => items.map(item => item.id === draft.id ? { ...item, url: output, appliedStartMs: item.startMs, appliedEndMs: item.endMs } : item)); setPreviewPaused(false); }
    } catch (error) { setComposeError(getApiErrorMessage(error)); }
    finally { setPicking(false); }
  }
  function moveClip(edge: 'start' | 'end', direction: number) {
    setDrafts(items => items.map(item => {
      if (item.id !== activeDraft?.id || !item.durationMs) return item;
      const start = item.startMs || 0, end = item.endMs || Math.min(item.durationMs, 90_000);
      if (edge === 'start') { const next = Math.max(0, end - 90_000, Math.min(end - 5_000, start + direction * 1000)); return { ...item, startMs: next }; }
      return { ...item, endMs: Math.min(item.durationMs, Math.max(start + 5_000, Math.min(start + 90_000, end + direction * 1000))) };
    }));
  }
  function dragClip(x: number, begin: boolean) {
    if (!activeDraft?.durationMs) return;
    const duration = activeDraft.durationMs;
    const ms = Math.round(Math.max(0, Math.min(1, x / trimWidth)) * duration / 1000) * 1000;
    if (begin) trimHandle.current = Math.abs(ms - (activeDraft.startMs || 0)) < Math.abs(ms - (activeDraft.endMs || duration)) ? 'start' : 'end';
    setDrafts(items => items.map(item => {
      if (item.id !== activeDraft.id || !item.durationMs) return item;
      const start = item.startMs || 0, end = item.endMs || item.durationMs;
      if (trimHandle.current === 'start') { const next = Math.max(0, Math.min(end - 5_000, Math.max(end - 90_000, ms))); return { ...item, startMs: next }; }
      return { ...item, endMs: Math.max(start + 5_000, Math.min(item.durationMs, start + 90_000, ms)) };
    }));
  }
  async function publish() {
    const draft = drafts[0];
    if (!draft || sending || picking) return;
    if (!(await live.ensure())) return;
    setSending(true); setComposeError('');
    try {
      if (composeSource) {
        await api.stories.reshare(composeSource.id, { caption: draft.caption.trim() });
        setAllStories(items => items.map(item => item.id === composeSource.id ? { ...item, reshared: true } : item));
      } else {
        const clipChanged = draft.kind === 'video' && draft.durationMs && (draft.startMs !== draft.appliedStartMs || draft.endMs !== draft.appliedEndMs);
        const uploadUrl = clipChanged && draft.originalUrl ? await trimStoryClip(draft.originalUrl, draft.startMs || 0, draft.endMs || Math.min(draft.durationMs!, 90_000)) : draft.url;
        const uploaded = await uploadFile(uploadUrl, draft.fileName, draft.mimeType, draft.kind, 'story');
        await api.stories.create({ mediaId: uploaded.id, caption: draft.caption.trim() });
      }
      setDrafts([]); setDraftIndex(0); setCompose(false); setComposeSource(null); query.refresh(); live.changed();
      if (standalone) router.canGoBack() ? router.back() : router.replace('/home');
    } catch (error) { setComposeError(getApiErrorMessage(error)); }
    finally { setSending(false); }
  }
  async function sendReply() {
    if (!current || !reply.trim() || replyBusy) return;
    setReplyBusy(true); setPaused(true);
    try {
      await api.stories.reply(current.id, { body: reply.trim(), requestKey: `story-reply-${Date.now()}` });
      setReply(''); setViewerError('');
    } catch (error) { setViewerError(getApiErrorMessage(error)); }
    finally { setReplyBusy(false); setPaused(false); }
  }
  async function like() {
    if (!current) return;
    const result = await live.perform(() => api.stories.like(current.id, !current.liked));
    if (result) { setAllStories(items => items.map(item => item.id === current.id ? { ...item, liked: !item.liked, likeCount: item.likeCount + (item.liked ? -1 : 1) } : item)); }
  }
  function reshare() {
    if (!current?.media || current.reshared) return;
    setComposeSource(current);
    setDrafts([{ id: current.id, kind: current.media.kind, url: mediaUrl(current.media.url), caption: current.caption || '', fileName: '', mimeType: current.media.kind === 'video' ? 'video/mp4' : 'image/jpeg' }]);
    setDraftIndex(0); setComposeError(''); setEmojiOpen(false); setPaused(true);
    viewerOpen.current = false; setViewerOwner('');
    pendingReshareComposer.current = true;
    if (Platform.OS !== 'ios') setTimeout(() => { pendingReshareComposer.current = false; setCompose(true); }, 350);
  }
  function closeComposer() {
    setCompose(false); setComposeSource(null); setDrafts([]); setEmojiOpen(false);
    if (standalone) router.canGoBack() ? router.back() : router.replace('/home');
  }
  if (!user) return standalone ? <View style={{ flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', gap: 15 }}><GText tone="white">Sign in to view stories.</GText><Pressable onPress={() => router.replace('/login')} style={{ padding: 14 }}><GText tone="white" weight="bold">Sign in</GText></Pressable></View> : null;
  const mine = groups.get(user.id)?.[0];
  const otherOwners = [...groups.entries()].filter(([key]) => key !== user.id).map(([, stories]) => stories[0]);
  return <>
    {!standalone ? <View style={styles.wrap}><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      <StoryTile story={mine} label="Your story" unseen={Boolean(mine)} add={() => void choose()} open={() => open(user.id)}/>
      {otherOwners.map(story => <StoryTile key={story.owner.id} story={story} unseen={Boolean(groups.get(story.owner.id)?.some(item => !item.viewed))} label={story.owner.name || 'Story'} open={() => open(story.owner.id)}/>)}
    </ScrollView></View> : <View style={{ flex: 1, backgroundColor: '#050505' }}>{!query.loading && !current && query.data ? <Pressable accessibilityLabel="Close unavailable story" onPress={() => router.canGoBack() ? router.back() : router.replace('/home')} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><GText tone="white">Story unavailable or expired. Tap to return.</GText></Pressable> : null}</View>}
    <Modal visible={compose} animationType="slide" onRequestClose={closeComposer}>
      <SafeAreaView edges={['top', 'bottom']} style={[styles.fullScreen, { backgroundColor: colors.background }]}><StatusBar barStyle={colors.background === '#000000' ? 'light-content' : 'dark-content'}/><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.composeHeader}><Pressable accessibilityLabel="Close story composer" onPress={closeComposer} style={styles.icon}><Ionicons name="close" size={27} color={colors.text}/></Pressable><GText weight="bold" style={styles.heading}>{composeSource ? 'Reshare to your story' : 'New story'}</GText><GText>{drafts.length ? `${draftIndex + 1} / ${drafts.length}` : ''}</GText></View>
          {activeDraft?.originalUrl && activeDraft.durationMs && !composeSource ? <View style={{ paddingHorizontal: 16, paddingVertical: 8, backgroundColor: colors.background }}>{activeDraft?.originalUrl && activeDraft.durationMs && !composeSource ? <View style={{ gap: 8 }}><GText weight="bold">Trim video · {Math.round(((activeDraft.endMs || 0) - (activeDraft.startMs || 0)) / 1000)}s selected</GText><View onLayout={event => setTrimWidth(event.nativeEvent.layout.width)} onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderGrant={event => dragClip(event.nativeEvent.locationX, true)} onResponderMove={event => dragClip(event.nativeEvent.locationX, false)} style={{ height: 42, justifyContent: 'center' }}><View style={{ height: 10, borderRadius: 5, backgroundColor: colors.border }}/><View pointerEvents="none" style={{ position: 'absolute', left: `${(activeDraft.startMs || 0) / activeDraft.durationMs * 100}%`, width: `${((activeDraft.endMs || 0) - (activeDraft.startMs || 0)) / activeDraft.durationMs * 100}%`, height: 10, borderRadius: 5, backgroundColor: colors.primary }}/><View pointerEvents="none" style={{ position: 'absolute', left: `${(activeDraft.startMs || 0) / activeDraft.durationMs * 100}%`, width: 18, height: 26, borderRadius: 9, backgroundColor: colors.primary }}/><View pointerEvents="none" style={{ position: 'absolute', left: `${(activeDraft.endMs || 0) / activeDraft.durationMs * 100}%`, width: 18, height: 26, borderRadius: 9, backgroundColor: colors.primary }}/></View><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><GText>Start {Math.floor((activeDraft.startMs || 0) / 1000)}s</GText><View style={{ flexDirection: 'row', gap: 12 }}><Pressable accessibilityLabel="Move clip start back one second" onPress={() => moveClip('start', -1)} style={styles.icon}><Ionicons name="remove-circle-outline" size={25} color={colors.text}/></Pressable><Pressable accessibilityLabel="Move clip start forward one second" onPress={() => moveClip('start', 1)} style={styles.icon}><Ionicons name="add-circle-outline" size={25} color={colors.text}/></Pressable></View></View><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><GText>End {Math.floor((activeDraft.endMs || 0) / 1000)}s</GText><View style={{ flexDirection: 'row', gap: 12 }}><Pressable accessibilityLabel="Move clip end back one second" onPress={() => moveClip('end', -1)} style={styles.icon}><Ionicons name="remove-circle-outline" size={25} color={colors.text}/></Pressable><Pressable accessibilityLabel="Move clip end forward one second" onPress={() => moveClip('end', 1)} style={styles.icon}><Ionicons name="add-circle-outline" size={25} color={colors.text}/></Pressable></View></View><Pressable onPress={() => void changeClip()} disabled={picking} style={[styles.choose, { borderColor: colors.border }]}><Ionicons name="cut-outline" size={20} color={colors.text}/><GText weight="bold">{picking ? 'Trimming…' : 'Apply clip'}</GText></Pressable></View> : null}</View> : null}
          <View style={[styles.composePreview, { backgroundColor: colors.surfaceSecondary }]}>{activeDraft?.kind === 'image' ? <Image source={{ uri: activeDraft.url }} style={StyleSheet.absoluteFill} resizeMode="contain"/> : activeDraft?.kind === 'video' ? <><VideoSurface uri={activeDraft.url} poster="" active muted={false} fit="contain" paused={previewPaused} loop/><Pressable accessibilityLabel={previewPaused ? 'Play story preview' : 'Pause story preview'} onPress={() => setPreviewPaused(value => !value)} style={StyleSheet.absoluteFill}/>{previewPaused ? <View pointerEvents="none" style={{ position: 'absolute', alignSelf: 'center', top: '45%' }}><Ionicons name="play-circle" size={54} color="#fff"/></View> : null}</> : <View style={styles.placeholder}><Ionicons name="images-outline" size={55} color={colors.textMuted}/><GText style={{ textAlign: 'center' }}>Choose a photo or video for your story</GText></View>}</View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.composePanel, { backgroundColor: colors.background }]}>
          {picking ? <View style={styles.busy}><AppSpinner color="#fff"/><GText tone="white">Preparing preview…</GText></View> : null}
          {activeDraft ? <><View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}><TextInput accessibilityLabel="Story caption" value={activeDraft.caption} onChangeText={value => setDrafts(items => items.map(item => item.id === activeDraft.id ? { ...item, caption: value } : item))} onSelectionChange={event => setCaptionSelection(event.nativeEvent.selection)} maxLength={500} multiline placeholder="Write something…" placeholderTextColor={colors.textMuted} style={[styles.captionInput, { flex: 1, color: colors.text, borderColor: colors.border }]}/><Pressable accessibilityLabel="Choose a sticker" onPress={() => setEmojiOpen(value => !value)} style={styles.icon}><Ionicons name="happy-outline" size={25} color={colors.text}/></Pressable></View>{emojiOpen ? <StickerPicker onPick={sticker => { const start = Math.min(captionSelection.start, activeDraft.caption.length), end = Math.min(captionSelection.end, activeDraft.caption.length); setDrafts(items => items.map(item => item.id === activeDraft.id ? { ...item, caption: (item.caption.slice(0, start) + sticker + item.caption.slice(end)).slice(0, 500) } : item)); setCaptionSelection({ start: start + sticker.length, end: start + sticker.length }); }} onClose={() => setEmojiOpen(false)}/> : null}</> : null}
          {composeError ? <GText style={styles.error}>{composeError}</GText> : null}
          <Pressable disabled={!drafts.length || sending || picking} onPress={() => void publish()} style={[styles.publish, { opacity: !drafts.length || sending || picking ? .45 : 1 }]}><GText tone="white" weight="bold">{sending ? 'Publishing…' : 'Share story'}</GText></Pressable>
        </ScrollView>
      </KeyboardAvoidingView></SafeAreaView>
    </Modal>
    <Modal visible={Boolean(viewerOwner && current)} animationType="fade" onRequestClose={closeViewer} onDismiss={() => { if (pendingReshareComposer.current) { pendingReshareComposer.current = false; setCompose(true); } }}>
      <SafeAreaView edges={['top', 'bottom']} style={styles.fullScreen} onTouchStart={event => { swipeFrom.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY }; }} onTouchEnd={event => { const start = swipeFrom.current; swipeFrom.current = null; if (!start || profileSheet || viewersOpen) return; const dy = event.nativeEvent.pageY - start.y; const dx = event.nativeEvent.pageX - start.x; if (dy > 100 && Math.abs(dx) < 80) closeViewer(); }}><StatusBar hidden={Platform.OS !== 'ios'} barStyle="light-content" backgroundColor="#050505"/><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        {current?.media?.kind === 'image' ? <Image source={{ uri: mediaUrl(current.media.url) }} resizeMode="contain" style={StyleSheet.absoluteFill}/> : current?.media?.kind === 'video' ? <VideoSurface key={current.id} uri={mediaUrl(current.media.url)} poster="" active muted={false} fit="contain" paused={paused || expanded || Boolean(reply)} loop={false} onProgress={(time, duration) => { if (duration > 0) setProgress(Math.min(1, time / duration)); }} onEnded={advance}/> : null}
        <View style={styles.viewerTop}>
          <ScrollView ref={bars} horizontal showsHorizontalScrollIndicator={false} scrollEnabled={sequence.length > 12} contentContainerStyle={styles.bars}>{sequence.map((story, position) => <View key={story.id} style={[styles.bar, { width: barWidth }]}><View style={[styles.barFill, { width: `${Math.round((position < index ? 1 : position === index ? progress : 0) * 100)}%` }]}/></View>)}</ScrollView>
          <View style={styles.ownerRow}><Pressable accessibilityLabel="View story owner's profile" onPress={() => { setPaused(true); setProfileSheet(true); }}>{owner?.avatarUrl ? <Image source={{ uri: mediaUrl(owner.avatarUrl) }} style={styles.ownerAvatar}/> : <View style={styles.ownerAvatarFallback}><Ionicons name="person" size={20} color="#fff"/></View>}</Pressable><Pressable accessibilityLabel="View story owner's profile" onPress={() => { setPaused(true); setProfileSheet(true); }} style={{ flex: 1 }}><GText tone="white" weight="bold" numberOfLines={1}>{owner?.name || 'Story'}</GText><GText style={styles.time}>{current?.createdAt ? ago(current.createdAt) : ''}{current?.isReshare ? '  ·  ↻ Reshared' : ''}</GText></Pressable>{viewerOwner === user.id ? <Pressable accessibilityLabel="See story viewers" onPress={() => { setPaused(true); void api.stories.viewers(current!.id).then(result => { setViewers(result.viewers); setViewersOpen(true); }).catch(error => setViewerError(getApiErrorMessage(error))); }} style={styles.icon}><Ionicons name="eye-outline" size={22} color="#fff"/><GText tone="white" style={{ fontSize: 10 }}>{current?.viewCount || 0}</GText></Pressable> : null}<Pressable accessibilityLabel="Close stories" onPress={closeViewer} style={styles.icon}><Ionicons name="close" size={27} color="#fff"/></Pressable></View>
        </View>
        <View style={styles.tapZones}><Pressable accessibilityLabel="Previous story" style={{ flex: 1 }} onPressIn={() => { pressAt.current = Date.now(); setPaused(true); }} onPressOut={() => setPaused(false)} onPress={() => { if (Date.now() - pressAt.current < 300) previous(); }}/><Pressable accessibilityLabel="Next story" style={{ flex: 2 }} onPressIn={() => { pressAt.current = Date.now(); setPaused(true); }} onPressOut={() => setPaused(false)} onPress={() => { if (Date.now() - pressAt.current < 300) advance(); }}/></View>
        <View pointerEvents="box-none" style={styles.viewerBottom}>
          {current?.caption ? <View style={styles.captionBox}><GText tone="white" numberOfLines={expanded ? undefined : 2} style={{ lineHeight: 21 }}>{current.caption}</GText>{current.caption.length > 100 ? <Pressable onPress={() => setExpanded(value => !value)}><GText tone="white" weight="bold">{expanded ? 'Show less' : 'View more'}</GText></Pressable> : null}</View> : null}
          {viewerError ? <GText style={styles.error}>{viewerError}</GText> : null}
          {viewerNotice ? <GText tone="white" style={{ fontSize: 13, textAlign: 'center' }}>{viewerNotice}</GText> : null}
          {viewerOwner !== user.id ? <View style={styles.viewerActions}><TextInput accessibilityLabel="Reply privately to story" value={reply} onChangeText={setReply} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)} onSubmitEditing={() => void sendReply()} returnKeyType="send" placeholder="Reply privately…" placeholderTextColor="#ddd" style={styles.reply}/>{reply.trim() ? <Pressable accessibilityLabel="Send story reply" disabled={replyBusy} onPress={() => void sendReply()} style={styles.actionIcon}><Ionicons name="send" size={24} color="#fff"/></Pressable> : null}<Pressable accessibilityLabel={current?.liked ? 'Unlike story' : 'Like story'} onPress={() => void like()} style={[styles.actionIcon, { backgroundColor: '#3339', borderRadius: 30 }]}><Ionicons name={current?.liked ? 'heart' : 'heart-outline'} size={27} color={current?.liked ? '#ff4b58' : '#fff'}/></Pressable>{current?.allowReshare ? <Pressable disabled={!!current.reshared} accessibilityLabel={current.reshared ? 'Story reshared' : 'Reshare story'} onPress={() => void reshare()} style={[styles.actionIcon, { opacity: current.reshared ? .6 : 1, backgroundColor: '#3339', borderRadius: 30 }]}><Ionicons name={current.reshared ? 'checkmark-circle' : 'repeat'} size={27} color="#fff"/></Pressable> : null}</View> : <Pressable accessibilityLabel="Add another story" onPress={() => { closeViewer(); void choose(); }} style={styles.ownAdd}><Ionicons name="add" size={19} color="#fff"/><GText tone="white" weight="bold">Add another story</GText></Pressable>}
        </View>
            {viewersOpen ? <View style={[StyleSheet.absoluteFill, { zIndex: 10, justifyContent: 'flex-end', backgroundColor: '#0009' }]}><Pressable accessibilityLabel="Close viewer list" onPress={() => { setViewersOpen(false); setPaused(false); }} style={StyleSheet.absoluteFill}/><View style={{ justifyContent: 'flex-end', flex: 1 }}><View style={{ maxHeight: '65%', backgroundColor: '#161616', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><GText tone="white" weight="bold" style={{ fontSize: 19 }}>Viewed by {viewers.length}</GText><Pressable accessibilityLabel="Close viewer list" onPress={() => { setViewersOpen(false); setPaused(false); }} style={styles.icon}><Ionicons name="close" size={24} color="#fff"/></Pressable></View><ScrollView>{viewers.map(entry => <View key={entry.user?.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 }}>{entry.user?.avatarUrl ? <Image source={{ uri: mediaUrl(entry.user.avatarUrl) }} style={styles.ownerAvatar}/> : <View style={styles.ownerAvatarFallback}><Ionicons name="person" size={20} color="#fff"/></View>}<GText tone="white" style={{ flex: 1 }}>{entry.user?.name || 'Gleenc member'}</GText>{entry.liked ? <Ionicons name="heart" size={18} color="#ff4b58"/> : null}{entry.reshared ? <Ionicons name="repeat" size={18} color="#fff"/> : null}</View>)}</ScrollView></View></View></View> : null}
            {profileSheet ? <View style={[StyleSheet.absoluteFill, { zIndex: 11, justifyContent: 'flex-end', backgroundColor: '#0009' }]}><Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close profile preview" onPress={() => { setProfileSheet(false); setPaused(false); }}/><View onTouchStart={event => { swipeFrom.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY }; }} onTouchEnd={event => { if (!swipeFrom.current) return; const delta = event.nativeEvent.pageY - swipeFrom.current.y; if (delta < -45) setProfileExpanded(true); if (delta > 65) { setProfileSheet(false); setProfileExpanded(false); setPaused(false); } }} style={{ minHeight: profileExpanded ? '70%' : 230, backgroundColor: '#1b1b1b', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, gap: 14 }}><View style={{ width: 42, height: 4, borderRadius: 3, backgroundColor: '#777', alignSelf: 'center' }}/><View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>{owner?.avatarUrl ? <Image source={{ uri: mediaUrl(owner.avatarUrl) }} style={{ width: 55, height: 55, borderRadius: 28 }}/> : null}<View><GText tone="white" weight="bold" style={{ fontSize: 18 }}>{profile.data?.name || owner?.name}</GText><GText tone="white">@{profile.data?.username || 'gleenc'}</GText></View></View><GText tone="white">{profile.data?.bio || ''}</GText><Pressable accessibilityLabel="Open full profile" onPress={() => { const targetId = viewerOwner; setProfileSheet(false); closeViewer(); router.push({ pathname: '/store', params: { userId: targetId } }); }} style={{ padding: 13, borderRadius: 12, backgroundColor: '#333' }}><GText tone="white" weight="bold">View profile</GText></Pressable></View></View> : null}
      </KeyboardAvoidingView></SafeAreaView>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  wrap: { minHeight: 103, paddingVertical: 0, marginTop: -6 }, row: { paddingHorizontal: 4, gap: 17, alignItems: 'center' }, tile: { width: 78, alignItems: 'center', gap: 5 }, circle: { width: 76, height: 76, borderRadius: 38, borderWidth: 3, padding: 3, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, circleImage: { width: '100%', height: '100%', borderRadius: 35 }, videoTile: { width: '100%', height: '100%', borderRadius: 35, overflow: 'hidden', backgroundColor: '#151515' }, plus: { position: 'absolute', bottom: 20, right: 0, width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' }, tileLabel: { fontSize: 11, maxWidth: 78, textAlign: 'center' },
  fullScreen: { flex: 1, backgroundColor: '#050505' }, composeHeader: { height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 10 }, heading: { fontSize: 19, flex: 1 }, icon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' }, composePreview: { flex: 1, minHeight: 180, backgroundColor: '#151515', overflow: 'hidden' }, placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 25 }, composePanel: { padding: 16, paddingBottom: 28, gap: 14, backgroundColor: '#111' }, chooseRow: { flexDirection: 'row', gap: 10 }, choose: { flex: 1, minHeight: 48, borderRadius: 13, borderWidth: 1, borderColor: '#454545', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }, busy: { flexDirection: 'row', alignItems: 'center', gap: 8 }, draftRow: { gap: 8 }, draftThumb: { width: 54, height: 65, borderRadius: 9, overflow: 'hidden', borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center', backgroundColor: '#333' }, removeDraft: { position: 'absolute', top: 2, right: 2, backgroundColor: '#000a', borderRadius: 10, padding: 1 }, captionInput: { color: '#fff', minHeight: 55, maxHeight: 120, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#454545', textAlignVertical: 'top' }, audienceRow: { gap: 7 }, audience: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 20, backgroundColor: '#303030' }, audienceActive: { backgroundColor: '#dc3531' }, toggle: { flexDirection: 'row', alignItems: 'center', gap: 8 }, error: { color: '#ff9c9c', fontSize: 13 }, publish: { minHeight: 50, backgroundColor: '#e33b35', borderRadius: 14, alignItems: 'center', justifyContent: 'center' }, helper: { color: '#aaa', fontSize: 11, lineHeight: 17 },
  viewerTop: { zIndex: 3, paddingTop: 7, paddingBottom: 8, backgroundColor: 'rgba(0,0,0,.48)' }, bars: { paddingHorizontal: 8, gap: 5 }, bar: { height: 3, borderRadius: 3, backgroundColor: '#ffffff66', overflow: 'hidden' }, barFill: { height: 3, backgroundColor: '#fff' }, ownerRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingTop: 10, gap: 10 }, ownerAvatar: { width: 38, height: 38, borderRadius: 19 }, ownerAvatarFallback: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#555', alignItems: 'center', justifyContent: 'center' }, time: { color: '#ddd', fontSize: 11 }, tapZones: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, flexDirection: 'row', zIndex: 1 }, viewerBottom: { position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 3, paddingHorizontal: 14, paddingBottom: 12, gap: 12, paddingTop: 10, backgroundColor: 'rgba(0,0,0,.48)' }, captionBox: { maxHeight: 175, gap: 5, paddingHorizontal: 4 }, viewerActions: { flexDirection: 'row', alignItems: 'center', gap: 7 }, reply: { flex: 1, height: 48, borderColor: '#ffffffaa', borderWidth: 1, borderRadius: 24, paddingHorizontal: 17, color: '#fff', backgroundColor: '#0008' }, actionIcon: { width: 42, height: 48, alignItems: 'center', justifyContent: 'center' }, ownAdd: { minHeight: 48, borderRadius: 24, backgroundColor: '#ffffff33', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
});
