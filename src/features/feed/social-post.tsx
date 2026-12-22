import { useEffect, useRef, useState } from 'react';
import { Image, Modal, Pressable, Share, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { GText } from '@/components/gleenc/text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAuth } from '@/hooks/use-auth';
import { api } from '@/services/api';
import { useLive } from '@/features/live/state';
import { useFeedState } from './feed-state';
import type { FeedItem } from './data';
import { SocialMedia } from './social-media';
import { StoryRing } from '@/features/stories/story-ring';
import { showDialog } from '@/features/experience/app-dialog';
import { postedAgo } from './posted-ago';

export function SocialPost({ item, active = true, expanded = false }: { item: FeedItem; active?: boolean; expanded?: boolean }) {
  const { colors } = useAppTheme();
  const { user } = useAuth();
  const router = useRouter();
  const live = useLive();
  const { refreshFeed } = useFeedState();
  const social = item.social!;
  const [liked, setLiked] = useState(Boolean(social?.viewerLiked));
  const [saved, setSaved] = useState(Boolean(social?.viewerSaved));
  const [saves, setSaves] = useState(item.saves || 0);
  const [following, setFollowing] = useState(Boolean(social?.repostedFromId ? social.originalFollowing : social?.viewerFollowing));
  const [reposterFollowing, setReposterFollowing] = useState(Boolean(social?.viewerFollowing));
  const [likes, setLikes] = useState(item.likes);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [quoteText, setQuoteText] = useState('');
  const [captionExpanded, setCaptionExpanded] = useState(expanded);
  const [repostCount, setRepostCount] = useState(item.reshares || 0);
  const swipeX = useRef(0);
  const navigating = useRef(false);
  useEffect(() => { setLiked(Boolean(social?.viewerLiked)); setSaved(Boolean(social?.viewerSaved)); setSaves(item.saves || 0); setLikes(item.likes); setFollowing(Boolean(social?.repostedFromId ? social.originalFollowing : social?.viewerFollowing)); setReposterFollowing(Boolean(social?.viewerFollowing)); setRepostCount(item.reshares || 0); }, [social?.viewerLiked, social?.viewerSaved, social?.viewerFollowing, item.likes, item.reshares, item.saves, item.id]);
  if (!social) return null;
  const detail = () => {
    if (expanded || navigating.current) return;
    navigating.current = true;
    router.push({ pathname: '/social-detail' as any, params: { id: social.postId } });
    setTimeout(() => { navigating.current = false; }, 800);
  };
  const visibleAuthorId = social.repostedFromId ? social.originalAuthorId || social.authorId : social.authorId;
  const visibleName = social.repostedFromId ? social.originalAuthorName || social.authorName : social.authorName;
  const visibleAvatar = social.repostedFromId ? social.originalAvatarUrl || social.avatarUrl : social.avatarUrl;
  const visibleUsername = social.repostedFromId ? social.originalUsername || '' : item.handle.replace(/^@/, '');
  const hasStory = social.repostedFromId ? social.originalHasUnseenStory : social.hasUnseenStory;
  const caption = item.description || '';
  const short = !captionExpanded && caption.length > 170 ? caption.slice(0, 170).trimEnd() + '…' : caption;
  const swipeProps = { onTouchStart: (event: any) => { swipeX.current = event.nativeEvent.pageX; }, onTouchEnd: (event: any) => { if (swipeX.current - event.nativeEvent.pageX > 80) detail(); } };
  async function toggleLike() {
    if (!user) { router.push('/login'); return; }
    const result = await live.perform(() => api.social.like(social.postId, !liked));
    if (result) { setLiked(!liked); setLikes(value => value + (liked ? -1 : 1)); }
  }
  async function toggleFollow() {
    if (!user) { router.push('/login'); return; }
    const result = await live.perform(() => api.people.follow(visibleAuthorId, !following));
    if (result) { setFollowing(!following); void refreshFeed(); }
  }
  async function toggleReposterFollow() {
    if (!user) { router.push('/login'); return; }
    const result = await live.perform(() => api.people.follow(social.authorId, !reposterFollowing));
    if (result) { setReposterFollowing(!reposterFollowing); void refreshFeed(); }
  }
  async function toggleSave() {
    if (!user) { router.push('/login'); return; }
    const result = await live.perform(() => api.social.save(social.postId, !saved));
    if (result) { setSaved(!saved); setSaves(value => Math.max(0, value + (saved ? -1 : 1))); }
  }
  async function share() {
    const base = String(live.capabilities.frontendUrl || '');
    const message = /^https:\/\//.test(base) ? `${base.replace(/\/$/, '')}/social/${encodeURIComponent(social.postId)}` : caption;
    await Share.share({ message: message || 'Gleenc social post' });
  }
  async function repost(text = '') {
    if (!user) { router.push('/login'); return; }
    try {
      const result = await live.perform(() => api.social.repost(social.repostedFromId || social.postId, { quoteText: text.trim() }));
      if (result) { setQuoteOpen(false); setQuoteText(''); setRepostCount(value => value + 1); void refreshFeed(); }
    } catch {
      // live.perform already shows the server error in the app dialog.
    }
  }
  function chooseRepost() {
    if (!user) { router.push('/login'); return; }
    showDialog('Repost this post', undefined, [
      { text: 'Repost now', onPress: () => { void repost(); } },
      { text: 'Repost with text', onPress: () => setQuoteOpen(true) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }
  return <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
    {social.repostedFromId ? <>
      <View style={styles.header}>
        <Pressable onPress={() => router.push({ pathname: '/store', params: { userId: social.authorId } })} accessibilityLabel={`View ${social.authorName} profile`}><View style={[styles.avatar, { backgroundColor: colors.primary }]}>{social.avatarUrl ? <Image source={{ uri: social.avatarUrl }} style={styles.avatarImage}/> : <GText tone="white" weight="bold">{social.authorName.slice(0,1)}</GText>}</View></Pressable>
        <Pressable onPress={() => router.push({ pathname: '/store', params: { userId: social.authorId } })} style={{ flex: 1 }}><GText weight="bold">{social.authorName}</GText><GText tone="muted" style={{ fontSize: 11 }}>{item.handle} · {postedAgo(item.createdAt)}</GText></Pressable>
        {!!user && user.id !== social.authorId ? <Pressable accessibilityLabel={reposterFollowing ? 'Unfollow reposter' : 'Follow reposter'} onPress={() => void toggleReposterFollow()} style={[styles.follow, { backgroundColor: reposterFollowing ? colors.surfaceSecondary : colors.text }]}><GText weight="bold" style={{ color: reposterFollowing ? colors.text : colors.background, fontSize: 12 }}>{reposterFollowing ? 'Following' : 'Follow'}</GText></Pressable> : null}
      </View>
      {social.quoteText ? <GText style={styles.quoteCaption}>{social.quoteText}</GText> : <GText tone="muted" style={styles.attribution}><Ionicons name="repeat" size={13}/> Reposted</GText>}
    </> : null}
    <View style={social.repostedFromId ? [styles.originalCard, { borderColor: colors.border }] : undefined}>
    <View style={styles.header} {...swipeProps}>
      <Pressable onPress={() => hasStory ? router.push({ pathname: '/story' as any, params: { storyOwnerId: visibleAuthorId } }) : router.push({ pathname: '/store', params: { userId: visibleAuthorId } })} accessibilityLabel={hasStory ? `View ${visibleName} story` : `View ${visibleName} profile`}><StoryRing size={40} active={!!hasStory}><View style={[styles.avatar, { backgroundColor: colors.primary }]}>{visibleAvatar ? <Image source={{ uri: visibleAvatar }} style={styles.avatarImage}/> : <GText tone="white" weight="bold">{visibleName.slice(0, 1)}</GText>}</View></StoryRing></Pressable>
      <Pressable onPress={() => router.push({ pathname: '/store', params: { userId: visibleAuthorId } })} style={{ flex: 1 }}><GText weight="bold" numberOfLines={1}>{visibleName}</GText><GText tone="muted" style={{ fontSize: 11 }}>@{visibleUsername || visibleName.toLowerCase().replace(/\s+/g, '')} · {postedAgo(item.createdAt)}</GText></Pressable>
      {!!user && user.id !== visibleAuthorId ? <Pressable accessibilityRole="button" accessibilityLabel={following ? 'Unfollow author' : 'Follow author'} onPress={() => void toggleFollow()} style={[styles.follow, { backgroundColor: following ? colors.surfaceSecondary : colors.text }]}><GText weight="bold" style={{ color: following ? colors.text : colors.background, fontSize: 12 }}>{following ? 'Following' : 'Follow'}</GText></Pressable> : null}
    </View>
    {caption ? <Pressable onPress={expanded ? () => setCaptionExpanded(value => !value) : detail} style={styles.captionBox}><GText style={styles.caption}>{short}</GText>{caption.length > 170 ? <GText weight="bold" style={{ color: colors.text }}>{expanded && captionExpanded ? 'Show less' : 'See more'}</GText> : null}</Pressable> : null}
    <SocialMedia media={social.media} active={active} views={item.views} onSwipeLeft={detail} inset={social.repostedFromId ? 42 : 20}/>
    </View>
    <View style={[styles.actions, { borderBottomColor: colors.border }]} {...swipeProps}>
      <View style={styles.actionGroup}>
      {user ? <>
      <Pressable accessibilityLabel={liked ? 'Unlike post' : 'Like post'} onPress={() => void toggleLike()} style={styles.action}><Ionicons name={liked ? 'heart' : 'heart-outline'} size={23} color={liked ? colors.primary : colors.text}/><GText>{likes}</GText></Pressable>
      <Pressable accessibilityLabel="Read social post comments" onPress={detail} style={styles.action}><Ionicons name="chatbubble-outline" size={22} color={colors.text}/><GText>{item.comments}</GText></Pressable>
      <Pressable accessibilityLabel="Repost or quote social post" onPress={chooseRepost} style={styles.action}><Ionicons name="repeat" size={23} color={colors.text}/><GText>{repostCount}</GText></Pressable>
      </> : null}
      <Pressable accessibilityLabel="Share social post" onPress={() => void share()} style={styles.action}><Ionicons name="paper-plane-outline" size={22} color={colors.text}/></Pressable>
      </View>
      {user ? <Pressable accessibilityLabel={saved ? 'Remove saved social post' : 'Save social post'} onPress={() => void toggleSave()} style={styles.action}><Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={23} color={saved ? colors.primary : colors.text}/><GText>{saves}</GText></Pressable> : null}
    </View>
    {social.collaborators.length ? <GText tone="muted" style={styles.collaborators}>With {social.collaborators.join(', ')}</GText> : null}
    <Modal visible={!!user && quoteOpen} transparent animationType="slide" onRequestClose={() => setQuoteOpen(false)}><View style={styles.modalBackdrop}><View style={[styles.quoteSheet, { backgroundColor: colors.surface }]}><GText weight="bold" style={{ fontSize: 18 }}>Repost</GText><GText tone="muted">Share with your followers or add your thoughts.</GText><TextInput accessibilityLabel="Your quote" value={quoteText} onChangeText={setQuoteText} multiline maxLength={2000} placeholder="Add your thoughts…" placeholderTextColor={colors.textMuted} style={[styles.quoteInput, { color: colors.text, backgroundColor: colors.surfaceSecondary }]}/><View style={{ flexDirection: 'row', gap: 10 }}><Pressable onPress={() => setQuoteOpen(false)} style={[styles.quoteButton, { backgroundColor: colors.surfaceSecondary }]}><GText>Cancel</GText></Pressable><Pressable onPress={() => void repost(quoteText)} style={[styles.quoteButton, { backgroundColor: colors.primary }]}><GText tone="white" weight="bold">{quoteText.trim() ? 'Post quote' : 'Repost'}</GText></Pressable></View></View></View></Modal>
  </View>;
}
const styles = StyleSheet.create({
  card: { marginHorizontal: 10, marginBottom: 4, borderWidth: 1, borderRadius: 18, overflow: 'hidden', paddingBottom: 5 },
  originalCard: { marginHorizontal: 10, marginBottom: 4, borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  quoteCaption: { paddingHorizontal: 12, paddingBottom: 10, lineHeight: 21 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10 },
  attribution: { fontSize: 11, paddingHorizontal: 12, paddingTop: 9 },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  avatarImage: { width: 40, height: 40, borderRadius: 20 },
  follow: { borderRadius: 20, paddingHorizontal: 13, minHeight: 34, alignItems: 'center', justifyContent: 'center' },
  captionBox: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 7, gap: 3 },
  caption: { lineHeight: 21, fontSize: 14 },
  collaborators: { paddingHorizontal: 12, paddingTop: 6, fontSize: 12 },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 7, borderBottomWidth: StyleSheet.hairlineWidth },
  actionGroup: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  action: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, minWidth: 40, minHeight: 48 },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0009' },
  quoteSheet: { padding: 20, gap: 13, borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  quoteInput: { minHeight: 100, borderRadius: 12, padding: 13, textAlignVertical: 'top' },
  quoteButton: { flex: 1, minHeight: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
