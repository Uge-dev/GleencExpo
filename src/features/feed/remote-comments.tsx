import { showDialog } from '@/features/experience/app-dialog';
import { useEffect, useMemo, useState } from 'react';
import { Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { api } from '@/services/api';
import { useAuth } from '@/hooks/use-auth';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useLive } from '@/features/live/state';
import { GText } from '@/components/gleenc/text';

type ProductComment = {
  id: string;
  body: string;
  parentCommentId?: string | null;
  isDeleted?: boolean;
  likeCount?: number;
  liked?: boolean;
  canEdit?: boolean;
  createdAt?: string;
  user?: { id?: string; name?: string; avatarUrl?: string | null };
};

export function RemoteCommentsSheet({ visible, close, productId, title }: {
  visible: boolean;
  close: () => void;
  productId: string;
  title: string;
}) {
  const { colors } = useAppTheme();
  const { user } = useAuth();
  const live = useLive();
  const [comments, setComments] = useState<ProductComment[]>([]);
  const [body, setBody] = useState('');
  const [reply, setReply] = useState<ProductComment | null>(null);
  const [editing, setEditing] = useState<ProductComment | null>(null);
  const [sort, setSort] = useState<'newest' | 'popular'>('newest');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function refresh() {
    if (!productId) return;
    setLoading(true);
    setError('');
    try {
      const result = await api.products.comments(productId, { limit: 100, offset: 0, sort });
      setComments(Array.isArray(result) ? result as ProductComment[] : []);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not load comments.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setBody('');
    setReply(null);
    setEditing(null);
    if (visible) void refresh();
  }, [visible, productId, sort]);

  const roots = useMemo(() => comments.filter(comment => !comment.parentCommentId), [comments]);
  async function toggleLike(comment: ProductComment) {
    if (!user) {
      showDialog('Sign in to continue', 'Sign in to like a comment.');
      return;
    }
    await live.perform(() => api.request(`/products/${encodeURIComponent(productId)}/comments/${encodeURIComponent(comment.id)}/like`, { method: comment.liked ? 'DELETE' : 'PUT', ...(!comment.liked ? { body: {} } : {}) }));
    await refresh();
  }
  async function submit() {
    if (!body.trim()) return;
    const created = await live.perform(() => editing ? api.request(`/products/${encodeURIComponent(productId)}/comments/${encodeURIComponent(editing.id)}`, { method: 'PUT', body: { body: body.trim() } }) : api.products.comment(productId, { body: body.trim(), ...(reply ? { parentCommentId: reply.id } : {}) }));
    if (created) {
      setBody('');
      setReply(null);
      setEditing(null);
      await refresh();
    }
  }
  function renderComment(comment: ProductComment, nested = false) {
    const replies = comments.filter(child => child.parentCommentId === comment.id);
    return <View key={comment.id} style={{ marginLeft: nested ? 38 : 0, paddingVertical: 11, borderBottomWidth: 1, borderColor: colors.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
        {comment.user?.avatarUrl ? <Image source={{ uri: comment.user.avatarUrl }} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surfaceSecondary }}/> : <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceSecondary }}><Ionicons name="person" size={18} color={colors.textMuted}/></View>}
        <View style={{ flex: 1, gap: 4 }}><GText weight="bold" style={{ fontSize: 13 }}>{comment.user?.name || 'Gleenc member'}</GText><GText style={{ fontSize: 14, lineHeight: 20 }}>{comment.isDeleted ? 'Comment deleted' : comment.body}</GText><GText tone="muted" style={{ fontSize: 10 }}>{comment.createdAt ? new Date(comment.createdAt).toLocaleDateString() : ''}</GText></View>
      </View>
      {!comment.isDeleted ? <View style={{ flexDirection: 'row', paddingLeft: 46, gap: 12 }}>
        <Pressable onPress={() => void toggleLike(comment)} style={{ minHeight: 44, minWidth: 44, flexDirection: 'row', alignItems: 'center', gap: 5 }} accessibilityLabel="Like comment"><Ionicons name={comment.liked ? 'heart' : 'heart-outline'} size={21} color={comment.liked ? colors.primary : colors.textMuted}/><GText tone="muted" style={{ fontSize: 11 }}>{comment.likeCount || 0}</GText></Pressable>
        {!nested ? <Pressable onPress={() => { setEditing(null); setReply(comment); }} style={{ minHeight: 44, justifyContent: 'center' }}><GText weight="bold" style={{ fontSize: 12 }}>Reply</GText></Pressable> : null}
        {comment.canEdit ? <Pressable onPress={() => { setReply(null); setEditing(comment); setBody(comment.body); }} style={{ minHeight: 44, justifyContent: 'center' }}><GText weight="bold" style={{ fontSize: 12 }}>Edit</GText></Pressable> : null}
      </View> : null}
      {replies.map(replyComment => renderComment(replyComment, true))}
    </View>;
  }

  return <Modal visible={visible} animationType="slide" transparent onRequestClose={close}>
    <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.46)' }}>
      <Pressable onPress={close} accessibilityLabel="Close comments" style={{ flex: 1 }}/>
      <SafeAreaView edges={['bottom']} style={{ height: '88%', backgroundColor: colors.background, borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: 'hidden' }}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={{ alignSelf: 'center', width: 38, height: 4, borderRadius: 2, backgroundColor: colors.border, marginTop: 9 }}/>
          <View style={{ paddingHorizontal: 18, paddingTop: 8, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderColor: colors.border }}>
            <View style={{ flex: 1 }}><GText weight="bold" style={{ fontSize: 19 }}>Comments · {comments.filter(comment => !comment.isDeleted).length}</GText><GText tone="muted" numberOfLines={1}>{title}</GText></View>
            <Pressable onPress={close} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="close" size={25} color={colors.text}/></Pressable>
          </View>
          <View style={{ flexDirection: 'row', gap: 18, paddingHorizontal: 18 }}>
            {(['newest', 'popular'] as const).map(value => <Pressable key={value} onPress={() => setSort(value)} style={{ minHeight: 42, justifyContent: 'center' }}><GText weight={sort === value ? 'bold' : 'medium'} tone={sort === value ? undefined : 'muted'}>{value === 'newest' ? 'Newest' : 'Popular'}</GText></Pressable>)}
            <Pressable onPress={() => void refresh()} style={{ marginLeft: 'auto', minHeight: 42, justifyContent: 'center' }} accessibilityLabel="Refresh comments"><Ionicons name="refresh" size={18} color={colors.textMuted}/></Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 18 }}>
            {loading && !comments.length ? <GText tone="muted" style={{ paddingVertical: 20 }}>Loading comments…</GText> : null}
            {error ? <GText tone="muted" style={{ paddingVertical: 16 }}>{error}</GText> : null}
            {!loading && !error && !roots.length ? <View style={{ alignItems: 'center', paddingVertical: 45, gap: 8 }}><Ionicons name="chatbubbles-outline" size={38} color={colors.textMuted}/><GText weight="bold">Start the conversation</GText><GText tone="muted">Ask a question or share your thoughts.</GText></View> : null}
            {roots.map(root => renderComment(root))}
          </ScrollView>
          <View style={{ padding: 12, borderTopWidth: 1, borderColor: colors.border, gap: 6 }}>
            {reply || editing ? <Pressable onPress={() => { setReply(null); setEditing(null); setBody(''); }}><GText tone="muted" style={{ fontSize: 12 }}>{editing ? 'Editing your comment' : `Replying to ${reply?.user?.name || 'comment'}`} · Cancel</GText></Pressable> : null}
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 9 }}><TextInput value={body} onChangeText={setBody} maxLength={500} multiline placeholder={user ? editing ? 'Edit comment…' : 'Add a comment…' : 'Sign in to comment…'} placeholderTextColor={colors.textMuted} style={{ flex: 1, minHeight: 46, maxHeight: 110, paddingHorizontal: 15, paddingVertical: 10, borderRadius: 23, backgroundColor: colors.surfaceSecondary, color: colors.text }}/><Pressable onPress={() => void submit()} disabled={!user || !body.trim()} style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.text, opacity: user && body.trim() ? 1 : 0.4 }} accessibilityLabel={editing ? 'Save comment' : 'Post comment'}><Ionicons name={editing ? 'checkmark' : 'arrow-up'} size={22} color={colors.background}/></Pressable></View>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  </Modal>;
}
