import { showDialog } from '@/features/experience/app-dialog';
import { useEffect, useRef, useState } from 'react';
import { Animated, AppState, Image, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '@/services/api';
import { useAuth } from '@/hooks/use-auth';
import { useAppTheme } from '@/hooks/use-app-theme';
import { VoiceRecorder } from '@/features/chat/voice';
import { ChatAlbum, type AlbumMessage } from './chat-album';
import { pickLibrary } from '@/features/media/picker';
import { retainMedia } from '@/features/media/retain-media';
import { secureId } from '@/features/account/guards';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StickerPicker } from '@/features/chat/sticker-picker';
import { pendingKey } from './pending';
import { pickUpload, pickDocument, uploadFile, saveBlob, cachePrivateBlob } from './media';
import { PrivateVoice } from './voice';
import { VideoSurface } from '@/features/feed/video-surface';
import { useLive, useServerQuery, rows } from './state';
import { Avatar, GText, Notice } from './ui';

const reactions = ['❤️', '👍', '😂', '😮', '🙏'];
const clock = (value: string) => new Date(value).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const day = (value: string) => new Date(value).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
const voiceLength = (ms?: number) => ms ? `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}` : 'Voice note';
const replyLabel = (message: any) => message?.attachment?.kind === 'voice' ? `♫  Voice note · ${voiceLength(message.attachment.durationMs)}` : message?.body || (message?.attachment ? 'Attachment' : 'Earlier message');

function PrivatePhoto({ file }: { file: { id: string; name?: string } }) {
  const [uri, setUri] = useState('');
  useEffect(() => { let active = true; void api.media.private(file.id).then(blob => cachePrivateBlob(blob, file.id + '-' + (file.name || 'photo'))).then(value => { if (active) setUri(value); }).catch(() => undefined); return () => { active = false; }; }, [file.id]);
  useEffect(() => () => { if (Platform.OS === 'web' && uri) URL.revokeObjectURL(uri); }, [uri]);
  return uri ? <Pressable accessibilityLabel="Open photo attachment" onPress={() => void api.media.private(file.id).then(blob => saveBlob(blob, file.name || 'photo.jpg'))}><Image source={{ uri }} style={{ width: 210, height: 170, borderRadius: 10 }}/></Pressable> : <View style={{ width: 210, height: 110, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="image-outline" size={30} color="#9A9A9A"/></View>;
}

export function ChatPage() {
  const { id, userId } = useLocalSearchParams<{ id?: string; userId?: string }>();
  const { user } = useAuth();
  const { colors, isDark } = useAppTheme();
  const router = useRouter();
  const live = useLive();
  const [conversationId, setConversationId] = useState(id || '');
  const [body, setBody] = useState('');
  const [voice, setVoice] = useState(false);
  const [voiceDraft, setVoiceDraft] = useState<{ uri: string; durationMs: number } | null>(null);
  const [albumDraft, setAlbumDraft] = useState<{ uri: string; name: string; mime: string; kind: 'chat_image' | 'chat_video'; caption: string; uploadedId?: string }[]>([]);
  const [albumIndex, setAlbumIndex] = useState(0);
  const { width: screenWidth } = useWindowDimensions();
  const albumKey = useRef<{ albumId: string; requestKey: string } | null>(null);
  const [albumSending, setAlbumSending] = useState(false);
  const voiceUpload = useRef<{ uri: string; id: string } | null>(null);
  const [stickers, setStickers] = useState(false);
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const [reply, setReply] = useState<{ id: string; body: string } | null>(null);
  const [selected, setSelected] = useState<any>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [archived, setArchived] = useState(false);
  const [offset, setOffset] = useState(0);
  const [history, setHistory] = useState<any[]>([]);
  const [notice, setNotice] = useState('');
  const scroll = useRef<ScrollView>(null);
  const messagePositions = useRef<Record<string, number>>({});
  const swipeStart = useRef<Record<string, { x: number; y: number }>>({});
  const swipeValues = useRef(new Map<string, Animated.Value>());
  function swipeValue(id: string) { let value = swipeValues.current.get(id); if (!value) { value = new Animated.Value(0); swipeValues.current.set(id, value); } return value; }
  const loadingOlder = useRef(false);
  const query = useServerQuery(() => api.chat.messages(conversationId, { limit: 50, offset }), 'messages:' + conversationId + ':' + offset, !!user && !!conversationId);
  const person = useServerQuery(() => api.people.get(userId || ''), 'chat-person:' + userId, !!userId);
  const messages = history;
  const albumGroups = new Map<string, any[]>();
  for (const message of messages) if (message.albumId && !message.deleted) albumGroups.set(message.albumId, [...(albumGroups.get(message.albumId) || []), message]);
  const displayMessages = messages.filter((message, index) => !message.albumId || message.deleted || messages.findIndex(candidate => candidate.albumId === message.albumId && !candidate.deleted) === index);

  useEffect(() => {
    if (!conversationId || !user?.id) return;
    let mounted = true;
    void AsyncStorage.getItem(`gleenc-voice-draft:${user.id}:${conversationId}`).then(raw => { if (mounted && raw) { const value = JSON.parse(raw); if (value?.uri && value.durationMs > 0) { setVoiceDraft(value); setVoice(true); } } }).catch(() => undefined);
    return () => { mounted = false; };
  }, [conversationId, user?.id]);
  function saveVoiceDraft(value: { uri: string; durationMs: number } | null) {
    setVoiceDraft(value);
    if (!conversationId || !user?.id) return;
    const key = `gleenc-voice-draft:${user.id}:${conversationId}`;
    void (value ? AsyncStorage.setItem(key, JSON.stringify(value)) : AsyncStorage.removeItem(key)).catch(() => undefined);
  }

  useEffect(() => { setHistory([]); setOffset(0); swipeValues.current.clear(); }, [conversationId]);
  useEffect(() => {
    if (!query.data) return;
    setHistory(current => {
      const byId = new Map(current.map(message => [message.id, message]));
      for (const message of rows(query.data?.messages)) byId.set(message.id, message);
      return [...byId.values()].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || String(a.id).localeCompare(String(b.id)));
    });
  }, [query.data]);

  useEffect(() => {
    if (!id && userId && user) void live.perform(() => api.chat.open(userId)).then(chat => { if (chat) setConversationId(chat.id); });
  }, [id, userId, user?.id]);
  useEffect(() => {
    if (!conversationId || !user) return;
    const timer = setInterval(() => { if (AppState.currentState === 'active') query.refresh(); }, 8000);
    return () => clearInterval(timer);
  }, [conversationId, user?.id, offset]);
  useEffect(() => {
    const unread = rows(query.data?.messages).filter(message => message.sender?.id !== user?.id && message.status !== 'read').map(message => message.id);
    if (unread.length && conversationId && AppState.currentState === 'active') void api.chat.ack(conversationId, unread, 'read').catch(() => undefined);
  }, [query.data, conversationId, user?.id]);

  async function action(messageId: string, input: Record<string, unknown>) {
    const result = await live.perform(() => api.chat.messageAction(conversationId, messageId, input));
    if (result) { if (input.action === 'hide') setHistory(current => current.filter(item => item.id !== messageId)); query.refresh(); }
  }
  async function send(attachmentId?: string, durationMs?: number): Promise<boolean> {
    if (!user || !conversationId || (!body.trim() && !attachmentId)) return false;
    if (!(await live.ensure())) return false;
    if (editing && !attachmentId) {
      await action(editing, { action: 'edit', body: body.trim() });
      setEditing(null); setBody('');
      return true;
    }
    const input = { ...(body.trim() ? { body: body.trim() } : {}), ...(attachmentId ? { attachmentId } : {}), ...(durationMs ? { durationMs } : {}), ...(reply ? { replyId: reply.id } : {}) };
    const pending = await pendingKey(user.id, 'message:' + conversationId, input);
    const result = await live.perform(() => api.chat.send(conversationId, input, pending.key));
    if (result) { await pending.finish(); setBody(''); setReply(null); setOffset(0); query.refresh(); return true; }
    return false;
  }
  async function attach(kind: 'photo' | 'document') {
    if (!(await live.ensure())) return;
    const file = kind === 'photo' ? await pickUpload('chat_image', 'chat') : await pickDocument('document');
    if (file) await send(file.id);
  }
  async function chooseAlbum() {
    const picked = await pickLibrary('mixed', 10, undefined, 'social');
    const next = await Promise.all(picked.map(async item => ({
      uri: await retainMedia(item.uri),
      name: item.fileName || (item.type === 'video' ? 'video.mp4' : 'photo.jpg'),
      mime: item.mimeType || (item.type === 'video' ? 'video/mp4' : 'image/jpeg'),
      kind: (item.type === 'video' ? 'chat_video' : 'chat_image') as 'chat_video' | 'chat_image',
      caption: '',
    })));
    if (next.length) { albumKey.current = null; setAlbumIndex(0); setAlbumDraft(next); }
  }
  async function sendAlbum() {
    if (!user || !conversationId || !albumDraft.length || albumSending) return;
    if (!(await live.ensure())) return;
    setAlbumSending(true);
    try {
      if (!albumKey.current) albumKey.current = { albumId: secureId('ALBUM'), requestKey: secureId('SEND') };
      const items: { attachmentId: string; body: string }[] = [];
      for (let index = 0; index < albumDraft.length; index++) {
        const item = albumDraft[index];
        const uploadedId = item.uploadedId || (await uploadFile(item.uri, item.name, item.mime, item.kind, 'chat')).id;
        if (!item.uploadedId) setAlbumDraft(current => current.map((value, i) => i === index ? { ...value, uploadedId } : value));
        items.push({ attachmentId: uploadedId, body: item.caption.trim() });
      }
      await api.chat.sendAlbum(conversationId, { albumId: albumKey.current.albumId, items, ...(reply ? { replyId: reply.id } : {}) }, albumKey.current.requestKey);
      albumKey.current = null; setAlbumDraft([]); setReply(null); query.refresh();
    } catch (error) { setNotice(String(error)); query.refresh(); }
    finally { setAlbumSending(false); }
  }
  function messageOptions(message: any) {
    setSelected(message);
  }
  function headerMenu() {
    showDialog('Conversation', undefined, [
      { text: muted ? 'Unmute notifications' : 'Mute notifications', onPress: () => void live.perform(() => api.chat.settings(conversationId, { muted: !muted })).then(result => { if (result) setMuted(!!result.muted); }) },
      { text: archived ? 'Move to inbox' : 'Archive chat', onPress: () => void live.perform(() => api.chat.settings(conversationId, { archived: !archived })).then(result => { if (result) setArchived(!!result.archived); }) },
      { text: 'Clear messages', style: 'destructive', onPress: () => showDialog('Clear this chat?', 'Messages will be hidden from your account.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Clear', style: 'destructive', onPress: () => void live.perform(() => api.chat.settings(conversationId, { clear: true })).then(() => query.refresh()) },
      ]) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }
  const IconButton = ({ name, label, onPress, disabled = false }: { name: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void; disabled?: boolean }) => <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={[styles.iconButton, { opacity: disabled ? .4 : 1 }]}><Ionicons name={name} size={22} color={colors.text}/></Pressable>;

  return <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: colors.background }}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={undefined}>
      <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <IconButton name="arrow-back" label="Back to messages" onPress={() => router.back()}/>
        <Pressable accessibilityRole="button" accessibilityLabel="View profile" onPress={() => userId && router.push({ pathname: '/store', params: { userId } })} style={styles.person}>
          <Avatar uri={person.data?.avatarUrl} name={person.data?.name || 'User'} size={42}/>
          <View style={{ flex: 1 }}><GText weight="bold" numberOfLines={1} style={{ fontSize: 16 }}>{person.data?.name || 'Conversation'}</GText><GText tone="muted" style={styles.subtle}>Private chat</GText></View>
        </Pressable>
        <IconButton name="ellipsis-vertical" label="Conversation options" onPress={headerMenu} disabled={!conversationId}/>
      </View>
      <Notice text={notice || query.error}/>
      <ScrollView ref={scroll} style={{ flex: 1, backgroundColor: isDark ? '#111715' : '#F5F7F6' }} contentContainerStyle={styles.messageList} keyboardShouldPersistTaps="handled" onContentSizeChange={() => { if (loadingOlder.current) { loadingOlder.current = false; return; } if (!offset) scroll.current?.scrollToEnd({ animated: true }); }}>
        {query.data?.nextOffset != null ? <Pressable accessibilityRole="button" onPress={() => { loadingOlder.current = true; setOffset(query.data!.nextOffset!); }} style={styles.older}><GText weight="bold" style={{ color: colors.primary }}>Load earlier messages</GText></Pressable> : null}
        {!messages.length && !query.loading ? <View style={styles.empty}><Ionicons name="chatbubbles-outline" size={38} color={colors.primary}/><GText weight="bold">Start the conversation</GText><GText tone="muted" style={{ textAlign: 'center' }}>Ask a question or share a photo with this person.</GText></View> : null}
        {displayMessages.map((message, index) => {
          const mine = message.sender?.id === user?.id;
          const date = day(message.createdAt);
          return <View key={message.id} onLayout={event => { messagePositions.current[message.id] = event.nativeEvent.layout.y; }}>
            {index === 0 || day(displayMessages[index - 1].createdAt) !== date ? <View style={[styles.date, { backgroundColor: colors.surface }]}><GText tone="muted" style={styles.subtle}>{date}</GText></View> : null}
            <Animated.View style={{ transform: [{ translateX: swipeValue(message.id) }] }}><Pressable onLongPress={() => messageOptions(message)} onTouchStart={event => { swipeStart.current[message.id] = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY }; }} onTouchMove={event => { const start = swipeStart.current[message.id]; if (!start) return; const dx = event.nativeEvent.pageX - start.x, dy = event.nativeEvent.pageY - start.y; if (dx > 0 && dx > Math.abs(dy) * 1.3) swipeValue(message.id).setValue(Math.min(78, dx)); }} onTouchEnd={event => { const start = swipeStart.current[message.id]; delete swipeStart.current[message.id]; Animated.spring(swipeValue(message.id), { toValue: 0, useNativeDriver: true }).start(); if (start && event.nativeEvent.pageX - start.x > 65 && Math.abs(event.nativeEvent.pageY - start.y) < 55) setReply({ id: message.id, body: replyLabel(message) }); }} style={[styles.bubble, mine ? styles.mine : styles.theirs, { backgroundColor: mine ? (isDark ? '#244D3E' : '#E0F4E8') : colors.surface, borderColor: colors.border }]}>
              {message.replyId ? <Pressable accessibilityLabel="Jump to replied message" onPress={() => { const y = messagePositions.current[message.replyId]; if (y !== undefined) scroll.current?.scrollTo({ y: Math.max(0, y - 75), animated: true }); else setNotice('Load earlier messages to view this reply.'); }} style={[styles.context, { backgroundColor: colors.surfaceSecondary }]}><Ionicons name={history.find(item => item.id === message.replyId)?.attachment?.kind === 'voice' ? 'mic-outline' : 'return-up-back-outline'} size={16} color={colors.primary}/><GText tone="muted" numberOfLines={2} style={{ flex: 1 }}>{replyLabel(history.find(item => item.id === message.replyId))}</GText></Pressable> : null}
              {message.context?.kind === 'story' ? <Pressable disabled={!message.context.expiresAt || Date.parse(message.context.expiresAt) <= Date.now()} accessibilityRole="button" accessibilityLabel="Open replied story" onPress={() => router.push({ pathname: '/story', params: { storyId: message.context.storyId } })} style={[styles.context, { backgroundColor: colors.surfaceSecondary }]}>{message.context.previewDataUrl ? <Image source={{ uri: message.context.previewDataUrl }} style={{ width: 52, height: 52, borderRadius: 8 }}/>: <View style={{ width: 52, height: 52, borderRadius: 8, backgroundColor: colors.border, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={message.context.mediaKind === 'video' ? 'videocam-outline' : 'image-outline'} size={23} color={colors.textMuted}/></View>}<View style={{ flex: 1, gap: 3 }}><GText weight="bold" numberOfLines={1}>Story reply</GText><GText tone="muted" numberOfLines={2}>{message.context.caption || (message.context.mediaKind === 'video' ? 'Video story' : 'Photo story')}</GText></View>{message.context.expiresAt && Date.parse(message.context.expiresAt) > Date.now() ? <Ionicons name="chevron-forward" size={17} color={colors.textMuted}/> : null}</Pressable> : message.context?.kind ? <Pressable onPress={() => message.context.kind === 'offer' ? router.push({ pathname: '/offer', params: { id: message.context.offerId } }) : router.push({ pathname: '/product', params: { productId: message.context.productId, postId: message.context.postId || '' } })} style={[styles.context, { backgroundColor: colors.surfaceSecondary }]}><Ionicons name={message.context.kind === 'offer' ? 'pricetag-outline' : 'cube-outline'} size={19} color={colors.primary}/><GText weight="bold" numberOfLines={2} style={{ flex: 1 }}>{message.context.product?.name || message.context.name || 'View product'}</GText><Ionicons name="chevron-forward" size={17} color={colors.textMuted}/></Pressable> : null}
              {message.albumId && !message.deleted ? <ChatAlbum items={(albumGroups.get(message.albumId) || []) as AlbumMessage[]} mine={mine} onDelete={(item, actionName) => { void action(item.id, { action: actionName }).catch(error => setNotice(String(error))); }}/> : <>{message.body ? <GText style={{ fontSize: 15, lineHeight: 21 }}>{message.body}</GText> : message.deleted ? <GText tone="muted">Message deleted</GText> : null}
              {message.attachment?.kind === 'voice' ? <PrivateVoice file={message.attachment}/> : String(message.attachment?.kind || '').includes('image') ? <PrivatePhoto file={message.attachment}/> : message.attachment ? <Pressable onPress={() => void api.media.private(message.attachment.id).then(blob => saveBlob(blob, message.attachment.name || 'attachment')).catch(error => setNotice(String(error)))} style={styles.attachment}><Ionicons name="document-text-outline" size={24} color={colors.primary}/><GText weight="bold" numberOfLines={1} style={{ flex: 1 }}>{message.attachment.name || 'Open attachment'}</GText><Ionicons name="download-outline" size={18} color={colors.textMuted}/></Pressable> : null}</>}
              <View style={styles.meta}>{message.attachment?.kind === 'voice' ? <GText tone="muted" style={styles.subtle}>{voiceLength(message.attachment.durationMs)} · </GText> : null}<GText tone="muted" style={styles.subtle}>{clock(message.createdAt)}</GText>{mine ? <Ionicons name={message.status === 'sent' ? 'checkmark' : 'checkmark-done'} size={15} color={message.status === 'read' ? '#2C83C5' : colors.textMuted}/> : null}</View>
            </Pressable>{rows(message.reactions).length ? <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', marginTop: -4, marginBottom: 5, borderRadius: 13, backgroundColor: colors.surfaceSecondary, paddingHorizontal: 7, paddingVertical: 2 }}><GText style={{ fontSize: 12 }}>{rows(message.reactions).map(reaction => reaction.emoji).join(' ')}{rows(message.reactions).length > 1 ? ` ${rows(message.reactions).length}` : ''}</GText></View> : null}</Animated.View>
          </View>;
        })}
      </ScrollView>
      {reply ? <View style={[styles.reply, { backgroundColor: colors.surfaceSecondary, borderLeftColor: colors.primary }]}><View style={{ flex: 1 }}><GText weight="bold">Replying</GText><GText tone="muted" numberOfLines={1}>{reply.body || 'Attachment'}</GText></View><IconButton name="close" label="Cancel reply" onPress={() => setReply(null)}/></View> : null}
      {editing ? <View style={styles.editing}><Ionicons name="create-outline" size={18} color={colors.primary}/><GText style={{ flex: 1 }}>Editing message</GText><IconButton name="close" label="Cancel editing" onPress={() => { setEditing(null); setBody(''); }}/></View> : null}
      <View style={[styles.composer, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
        {voice ? <VoiceRecorder open draft={voiceDraft} onDraft={saveVoiceDraft} close={() => { voiceUpload.current = null; setVoice(false); }} onSend={async attachment => { let id = voiceUpload.current?.uri === attachment.uri ? voiceUpload.current.id : ''; if (!id) { const file = await uploadFile(attachment.uri, attachment.name, attachment.mime, 'voice', 'chat'); id = file.id; voiceUpload.current = { uri: attachment.uri, id }; } if (!(await send(id, attachment.durationMs))) throw new Error('Could not send the voice message. Tap Send again to retry.'); voiceUpload.current = null; }}/> : <>
          <IconButton name="add-circle-outline" label="Choose photos and videos" onPress={() => void chooseAlbum().catch(error => setNotice(String(error)))}/>
          <IconButton name="happy-outline" label="Choose a sticker" onPress={() => { Keyboard.dismiss(); setStickers(value => !value); }}/>
          <TextInput accessibilityLabel="Write a message" value={body} onChangeText={setBody} onSelectionChange={event => setSelection(event.nativeEvent.selection)} placeholder="Message" placeholderTextColor={colors.textMuted} multiline maxLength={1600} style={[styles.input, { backgroundColor: colors.surfaceSecondary, color: colors.text }]}/>
          {body.trim() ? <Pressable accessibilityRole="button" accessibilityLabel={editing ? 'Save message' : 'Send message'} onPress={() => { setStickers(false); void send().catch(error => setNotice(String(error))); }} style={[styles.send, { backgroundColor: colors.primary }]}><Ionicons name="send" size={19} color="#FFFFFF"/></Pressable> : <><IconButton name="document-attach-outline" label="Attach a document" onPress={() => void attach('document').catch(error => setNotice(String(error)))}/><IconButton name="mic-outline" label="Record voice message" onPress={() => { setStickers(false); setVoice(true); }}/></>}
        </>}
      </View>
      {stickers && !voice ? <StickerPicker onPick={sticker => { const start = Math.min(selection.start, body.length), end = Math.min(selection.end, body.length); setBody(value => (value.slice(0, start) + sticker + value.slice(end)).slice(0, 1600)); setSelection({ start: start + sticker.length, end: start + sticker.length }); }} onClose={() => setStickers(false)}/> : null}
    </KeyboardAvoidingView>
    <Modal visible={albumDraft.length > 0} animationType="slide" onRequestClose={() => !albumSending && setAlbumDraft([])}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={[styles.header, { borderBottomColor: colors.border }]}><Pressable accessibilityLabel="Cancel album" disabled={albumSending} onPress={() => setAlbumDraft([])} style={styles.iconButton}><Ionicons name="close" size={25} color={colors.text}/></Pressable><GText weight="bold" style={{ fontSize: 18, flex: 1 }}>{Math.min(albumIndex + 1, albumDraft.length)} of {albumDraft.length}</GText></View>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView horizontal pagingEnabled keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} onMomentumScrollEnd={event => setAlbumIndex(Math.round(event.nativeEvent.contentOffset.x / screenWidth))}>
            {albumDraft.map((item, index) => <View key={item.uri} style={{ width: screenWidth, flex: 1, paddingHorizontal: 10, paddingTop: 10 }}>
              <View style={{ flex: 1, backgroundColor: colors.surfaceSecondary, borderRadius: 18, overflow: 'hidden' }}>{item.kind === 'chat_image' ? <Image source={{ uri: item.uri }} style={{ width: '100%', height: '100%' }} resizeMode="contain"/> : <VideoSurface uri={item.uri} poster="" active={albumIndex === index} muted paused={albumIndex !== index} fit="contain"/>}<Pressable accessibilityLabel={`Remove item ${index + 1}`} onPress={() => { setAlbumDraft(current => current.filter((_, i) => i !== index)); setAlbumIndex(current => Math.max(0, Math.min(current, albumDraft.length - 2))); }} style={{ position: 'absolute', top: 8, right: 8, backgroundColor: '#0009', borderRadius: 20, padding: 7 }}><Ionicons name="close" size={22} color="#fff"/></Pressable></View>
            </View>)}
          </ScrollView>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 9, padding: 12 }}><TextInput accessibilityLabel={`Caption for item ${albumIndex + 1}`} value={albumDraft[albumIndex]?.caption || ''} onChangeText={caption => setAlbumDraft(current => current.map((value, i) => i === albumIndex ? { ...value, caption } : value))} placeholder="Add a message to this item" placeholderTextColor={colors.textMuted} multiline maxLength={1600} style={{ flex: 1, minHeight: 50, maxHeight: 110, color: colors.text, backgroundColor: colors.surfaceSecondary, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 12 }}/><Pressable accessibilityRole="button" accessibilityLabel="Send all selected media" disabled={albumSending || !albumDraft.length} onPress={() => void sendAlbum()} style={{ width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, opacity: albumSending ? .6 : 1 }}><Ionicons name={albumSending ? 'ellipsis-horizontal' : 'send'} size={21} color="#fff"/></Pressable></View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
    {selected ? <Modal transparent visible animationType="slide" onRequestClose={() => setSelected(null)}><View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#0007' }}><Pressable style={StyleSheet.absoluteFill} onPress={() => setSelected(null)}/><View style={[styles.sheet, { backgroundColor: colors.surface, borderTopColor: colors.border }]}><View style={styles.sheetTop}><GText weight="bold">Message options</GText><IconButton name="close" label="Close message options" onPress={() => setSelected(null)}/></View><View style={styles.reactions}>{reactions.map(emoji => <Pressable key={emoji} accessibilityLabel={`React ${emoji}`} onPress={() => { void action(selected.id, { action: 'react', emoji }); setSelected(null); }} style={[styles.reaction, { backgroundColor: colors.surfaceSecondary }]}><GText>{emoji}</GText></Pressable>)}</View><Pressable style={styles.option} onPress={() => { setReply({ id: selected.id, body: selected.body || '' }); setSelected(null); }}><Ionicons name="return-up-back-outline" size={21} color={colors.text}/><GText>Reply</GText></Pressable>{selected.sender?.id === user?.id && !selected.deleted ? <><Pressable style={styles.option} onPress={() => { setEditing(selected.id); setBody(selected.body || ''); setSelected(null); }}><Ionicons name="create-outline" size={21} color={colors.text}/><GText>Edit</GText></Pressable>{Date.now() - Date.parse(selected.createdAt) <= 48 * 60 * 60 * 1000 ? <Pressable style={styles.option} onPress={() => { void action(selected.id, { action: 'delete' }); setSelected(null); }}><Ionicons name="trash-outline" size={21} color={colors.error}/><GText style={{ color: colors.error }}>Delete for everyone</GText></Pressable> : null}</> : null}<Pressable style={styles.option} onPress={() => { void action(selected.id, { action: 'hide' }); setSelected(null); }}><Ionicons name="eye-off-outline" size={21} color={colors.text}/><GText>Delete for me</GText></Pressable></View></View></Modal> : null}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  header: { minHeight: 64, borderBottomWidth: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, gap: 3 },
  iconButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  person: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54 },
  subtle: { fontSize: 11 },
  messageList: { flexGrow: 1, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12, gap: 2 },
  older: { alignSelf: 'center', padding: 12 },
  empty: { alignItems: 'center', justifyContent: 'center', gap: 12, padding: 30, marginTop: 90 },
  date: { alignSelf: 'center', borderRadius: 14, paddingHorizontal: 11, paddingVertical: 4, marginVertical: 5 },
  bubble: { maxWidth: '88%', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 17, borderWidth: 1, gap: 3, marginBottom: 1 },
  mine: { alignSelf: 'flex-end', borderBottomRightRadius: 5 },
  theirs: { alignSelf: 'flex-start', borderBottomLeftRadius: 5 },
  context: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 11 },
  attachment: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 },
  meta: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', gap: 4 },
  reply: { flexDirection: 'row', alignItems: 'center', borderLeftWidth: 3, paddingLeft: 12 },
  editing: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 12 },
  composer: { minHeight: 66, borderTopWidth: 1, flexDirection: 'row', alignItems: 'flex-end', padding: 8, gap: 4 },
  input: { flex: 1, maxHeight: 120, minHeight: 43, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 10, fontSize: 15 },
  send: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, borderTopWidth: 1, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 16, paddingBottom: 30, gap: 8 },
  sheetTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  reactions: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 8 },
  reaction: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  option: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10 },
});
