import { useEffect, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GText } from '@/components/gleenc/text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAuth } from '@/hooks/use-auth';
import { api } from '@/services/api';
import { useLive, useServerQuery, rows } from '@/features/live/state';
import { SocialPost } from '@/features/feed/social-post';
import { mapSocialPost } from '@/features/feed/remote-feed';

export default function SocialDetail() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const { colors } = useAppTheme();
  const live = useLive();
  const post = useServerQuery(() => api.social.get(id || ''), 'social-detail:' + id, !!id);
  const [offset, setOffset] = useState(0);
  const comments = useServerQuery(() => api.social.comments(id || '', { limit: 100, offset }), 'social-comments:' + id + ':' + offset + ':' + (user?.id || ''), !!id && !!user);
  const [all, setAll] = useState<any[]>([]);
  const [body, setBody] = useState('');
  const [parent, setParent] = useState<any>(null);
  const [editing, setEditing] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(() => { setOffset(0); setAll([]); setBody(''); setParent(null); setEditing(null); }, [id, user?.id]);
  useEffect(() => {
    if (!user || !comments.data) return;
    setAll(existing => offset === 0 ? rows(comments.data?.comments) : [...new Map([...existing, ...rows(comments.data?.comments)].map(item => [item.id, item])).values()]);
  }, [comments.data, offset, user?.id]);
  useEffect(() => { if (!id || !user) return; const timer = setTimeout(() => void api.social.view(id).catch(() => undefined), 2000); return () => clearTimeout(timer); }, [id, user?.id]);
  const item = post.data ? mapSocialPost(post.data) : null;
  async function send() {
    if (!user || !id || !body.trim() || busy) return;
    setBusy(true); setNotice('');
    const result = await live.perform(() => editing ? api.social.editComment(id, editing.id, { body: body.trim() }) : api.social.comment(id, { body: body.trim(), ...(parent ? { parentId: parent.id } : {}) }));
    if (result) { setBody(''); setParent(null); setEditing(null); setOffset(0); comments.refresh(); post.refresh(); }
    else setNotice('Could not post your comment. Please try again.');
    setBusy(false);
  }
  async function toggleLike(comment: any) {
    if (!user || !id) return;
    const result = await live.perform(() => api.social.commentLike(id, comment.id, !comment.liked));
    if (result) { comments.refresh(); }
  }
  return <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: colors.background }}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={undefined}>
      <View style={[styles.header, { borderBottomColor: colors.border }]}><Pressable accessibilityLabel="Back" onPress={() => router.back()} style={styles.back}><Ionicons name="arrow-back" size={24} color={colors.text}/></Pressable><GText weight="bold" style={{ fontSize: 18 }}>Post</GText></View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        {post.loading && !post.data ? <GText tone="muted">Loading post…</GText> : post.error ? <GText style={{ color: colors.error }}>{post.error}</GText> : null}
        {item ? <SocialPost item={item} expanded active/> : null}
        {user ? <>
        <View style={styles.commentsHeading}><GText weight="bold" style={{ fontSize: 18 }}>Comments</GText><GText tone="muted">{item?.comments ?? all.length}</GText></View>
        {comments.error ? <Pressable onPress={comments.refresh}><GText style={{ color: colors.error }}>{comments.error} · Retry</GText></Pressable> : null}
        {comments.loading && !comments.data ? <GText tone="muted">Loading comments…</GText> : null}
        {!all.length && !comments.loading ? <GText tone="muted" style={{ paddingHorizontal: 16 }}>Start the conversation.</GText> : null}
        {all.map(comment => <View key={comment.id} style={[styles.comment, { borderBottomColor: colors.border, marginLeft: comment.parentId ? 36 : 0 }]}>
          {comment.author?.avatarUrl ? <Image source={{ uri: comment.author.avatarUrl }} style={styles.avatar}/> : <View style={[styles.avatar, { backgroundColor: colors.surfaceSecondary, alignItems: 'center', justifyContent: 'center' }]}><Ionicons name="person" size={19} color={colors.textMuted}/></View>}
          <View style={{ flex: 1, gap: 5 }}><GText weight="bold" style={{ fontSize: 13 }}>{comment.author?.name || 'Gleenc member'}</GText><GText style={{ lineHeight: 20 }}>{comment.deleted ? 'Comment removed' : comment.body}</GText><GText tone="muted" style={{ fontSize: 11 }}>{new Date(comment.createdAt).toLocaleString()}</GText>
            {!comment.deleted ? <View style={styles.commentActions}><Pressable accessibilityLabel="Like comment" onPress={() => toggleLike(comment)} style={styles.action}><Ionicons name={comment.liked ? 'heart' : 'heart-outline'} size={21} color={comment.liked ? colors.primary : colors.textMuted}/><GText tone="muted" style={{ fontSize: 12 }}>{comment.likeCount || 0}</GText></Pressable><Pressable onPress={() => { setEditing(null); setParent(comment); }} style={styles.action}><GText weight="bold" style={{ fontSize: 12 }}>Reply</GText></Pressable>{comment.canEdit ? <Pressable onPress={() => { setParent(null); setEditing(comment); setBody(comment.body); }} style={styles.action}><GText weight="bold" style={{ fontSize: 12 }}>Edit</GText></Pressable> : null}</View> : null}
          </View>
        </View>)}
        {comments.data?.nextOffset != null ? <Pressable onPress={() => setOffset(Number(comments.data?.nextOffset))} style={styles.more}><GText weight="bold" style={{ color: colors.primary }}>Load more comments</GText></Pressable> : null}
        </> : null}
      </ScrollView>
      {user ? <View style={[styles.composer, { borderTopColor: colors.border, backgroundColor: colors.surface }]}>
        {parent || editing ? <View style={styles.replying}><GText tone="muted" style={{ flex: 1 }}>{editing ? 'Editing your comment' : `Replying to ${parent.author?.name || 'comment'}`}</GText><Pressable onPress={() => { setParent(null); setEditing(null); setBody(''); }}><Ionicons name="close" size={18} color={colors.text}/></Pressable></View> : null}
        {notice ? <GText style={{ color: colors.error, fontSize: 12 }}>{notice}</GText> : null}
        <View style={styles.inputRow}><TextInput accessibilityLabel={editing ? 'Edit comment' : parent ? 'Write a reply' : 'Write a comment'} value={body} onChangeText={setBody} maxLength={500} multiline placeholder={editing ? 'Edit your comment…' : parent ? 'Write a reply…' : 'Add a comment…'} placeholderTextColor={colors.textMuted} style={[styles.input, { color: colors.text, backgroundColor: colors.surfaceSecondary }]}/><Pressable accessibilityLabel={editing ? 'Save comment' : 'Post comment'} disabled={!body.trim() || busy} onPress={() => void send()} style={[styles.send, { backgroundColor: body.trim() && !busy ? colors.primary : colors.border }]}><Ionicons name={editing ? 'checkmark' : 'send'} size={19} color="#fff"/></Pressable></View>
      </View> : <Pressable onPress={() => router.push('/login')} style={styles.signIn}><GText weight="bold" style={{ color: colors.primary }}>Sign in to comment</GText></Pressable>}
    </KeyboardAvoidingView>
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  header: { height: 52, borderBottomWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8 }, back: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' }, content: { paddingTop: 12, paddingBottom: 26 }, commentsHeading: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 16 }, comment: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth }, avatar: { width: 34, height: 34, borderRadius: 17 }, commentActions: { flexDirection: 'row', gap: 8, paddingTop: 5, flexWrap: 'wrap' }, action: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, minWidth: 44 }, more: { alignSelf: 'center', padding: 15 }, composer: { borderTopWidth: 1, padding: 10, gap: 6 }, replying: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 9 }, inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 }, input: { flex: 1, minHeight: 44, maxHeight: 105, borderRadius: 22, paddingHorizontal: 15, paddingVertical: 10, textAlignVertical: 'top' }, send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }, signIn: { alignItems: 'center', padding: 16 },
});
