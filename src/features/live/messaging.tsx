import { showDialog } from '@/features/experience/app-dialog';
import { useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '@/hooks/use-auth';
import { api } from '@/services/api';
import { useLive, useServerQuery, rows, object } from './state';
import { Page, Card, GText, QueryState, Member, Avatar } from './ui';
import { StoryTray } from '@/features/stories/story-tray';
import { activityListStyles, MessagesEntry } from '@/features/notifications/messages-entry';
import { useAppTheme } from '@/hooks/use-app-theme';
const iconFor: Record<string, any> = { welcome:'sparkles', 'email-verified':'mail-open', 'tier-approved':'shield-checkmark', 'verification-submitted':'time', like: 'heart', comment: 'chatbubble', follow: 'person-add', reshare: 'repeat', offer: 'pricetag', order: 'bag-check', payment: 'card', delivery: 'cube', message: 'chatbubbles', review: 'star', refund: 'arrow-undo', verification: 'shield-checkmark',sale:'bag-check',wallet:'wallet','delivery-confirmed':'checkmark-done-circle',issue:'alert-circle','issue-reply':'chatbubble-ellipses','offer-answer':'pricetag',mention:'at',collaboration:'people',social_comment:'chatbubble',social_reply:'chatbubble-ellipses',story_like:'heart' };
const tintFor: Record<string, string> = { welcome:'#C58A20', 'email-verified':'#238C52', 'tier-approved':'#238C52', 'verification-submitted':'#4983CE', like: '#E54761', comment: '#4983CE', follow: '#8864CC', reshare: '#D1912D', offer: '#208B69', order: '#208B69', payment: '#367FC4', delivery: '#A56C37', review: '#D4A22E', refund: '#986AC2' };
export function AlertsPage() {
  const { user } = useAuth();
  const live = useLive();
  const router = useRouter();
  const { colors } = useAppTheme();
  const [offset, setOffset] = useState(0);
  const notices = useServerQuery(() => api.notifications.list({ limit: 50, offset }), 'notifications:' + offset, !!user);
  useEffect(() => {
    if (!user) return;
    const timer = setInterval(() => { if (AppState.currentState === 'active') notices.refresh(); }, 15000);
    return () => clearInterval(timer);
  }, [user?.id, offset]);
  function openNotification(n: any) {
    const data = object(n.data), kind = String(n.kind), legacy = String(n.actionPath || '');
    if (kind === 'welcome') router.push('/edit-profile');
    else if (['email-verified', 'tier-approved', 'verification-submitted', 'verification'].includes(kind)) router.push('/verification');
    else if (kind.startsWith('offer')) router.push({ pathname: '/offer', params: { id: n.targetId } });
    else if (kind === 'message') router.push({ pathname: '/chat', params: { id: n.targetId, userId: n.actors?.[0]?.id || '' } });
    else if (kind.startsWith('issue') || kind === 'refund') router.push('/issues');
    else if (kind === 'wallet') router.push('/wallet');
    else if (['delivery', 'delivery-confirmed'].includes(kind) && data.packageId && data.orderId) router.push({ pathname: '/delivery-progress' as any, params: { orderId: data.orderId, packageId: data.packageId } });
    else if (['order', 'sale', 'delivery', 'delivery-confirmed'].includes(kind)) router.push({ pathname: '/order-details', params: { id: data.orderId || n.targetId } });
    else if (kind === 'payment') router.push('/payments');
    else if (['mention', 'collaboration', 'social_comment', 'social_reply'].includes(kind)) router.push({ pathname: '/social-detail', params: { id: data.postId || n.targetId } });
    else if (['like', 'comment', 'reshare', 'review'].includes(kind)) router.push({ pathname: '/product', params: { productId: data.productId || n.targetId } });
    else if (kind === 'collaboration_invite' && n.actors?.[0]) router.push({ pathname: '/store', params: { userId: n.actors[0].id } });
    else if (kind === 'follow' && n.actors?.[0]) router.push({ pathname: '/store', params: { userId: n.actors[0].id } });
    else if (/^\/products\/[A-Za-z0-9_-]+$/.test(legacy)) router.push({ pathname: '/product', params: { productId: legacy.split('/').pop()! } });
    else router.push('/orders');
  }
  const notifications = rows(notices.data?.notifications);
  return <Page title="Your Activity" right={
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Search stories" onPress={() => router.push('/story-search' as any)} style={activityStyles.headerButton}>
        <Ionicons name="search-outline" size={24} color={colors.text}/>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Story privacy settings" onPress={() => router.push('/story-settings' as any)} style={activityStyles.headerButton}>
        <Ionicons name="ellipsis-vertical" size={23} color={colors.text}/>
      </Pressable>
    </View>
  }>
    <Member>
      <StoryTray/>
      <View>
        <MessagesEntry unreadCount={live.counts.messageCount} onPress={() => router.push('/messages' as any)}/>
        <QueryState query={notices}>
          {notices.data && !notifications.length ? (
            <View style={activityStyles.empty}>
              <Ionicons name="checkmark-circle-outline" size={30} color={colors.textMuted}/>
              <GText weight="bold">You’re all caught up</GText>
            </View>
          ) : null}
          {notifications.map(n => {
            const actors = rows(n.actors);
            return <Pressable
              key={n.id}
              accessibilityRole="button"
              onPress={() => { void live.perform(() => api.notifications.read([n.id]), { verified: false, terms: false }).then(() => { notices.refresh(); openNotification(n); }).catch(() => undefined); }}
              style={({ pressed }) => [activityListStyles.row, { borderBottomColor: colors.border, opacity: pressed ? 0.65 : 1 }]}>
              {actors.length ? <Avatar uri={actors[0].avatarUrl} name={actors[0].name} size={46}/> : (
                <View style={[activityListStyles.icon, { backgroundColor: colors.surfaceSecondary }]}>
                  <Ionicons name={iconFor[n.kind] || 'notifications-outline'} size={23} color={tintFor[n.kind] || colors.primary}/>
                </View>
              )}
              <View style={{ flex: 1, gap: 4 }}>
                <GText weight={n.unread ? 'bold' : 'medium'} style={{ lineHeight: 21 }}>
                  {actors.map(p => p.name).join(', ')}{n.othersCount > 0 ? ` and ${n.othersCount} others` : ''}{actors.length || n.othersCount > 0 ? ' ' : ''}{activityText(n)}
                </GText>
                {n.body ? <GText tone="muted">{n.body}</GText> : null}
                <GText tone="muted" style={{ fontSize: 11 }}>{new Date(n.updatedAt || n.createdAt).toLocaleString()}</GText>
              </View>
              {n.unread ? <View style={[activityStyles.unreadDot, { backgroundColor: colors.primary }]}/> : null}
            </Pressable>;
          })}
        </QueryState>
        {notifications.length >= 50 ? (
          <Pressable onPress={() => setOffset(v => v + 50)} style={{ alignSelf: 'center', padding: 12 }}>
            <GText weight="bold">Show older activity</GText>
          </Pressable>
        ) : null}
      </View>
    </Member>
  </Page>;
}

export function MessagesPage() {
  const { user } = useAuth();
  const live = useLive();
  const router = useRouter();
  const { colors } = useAppTheme();
  const [archived, setArchived] = useState(false);
  const [offset, setOffset] = useState(0);
  const [search, setSearch] = useState('');
  const [newChat, setNewChat] = useState(false);
  const threads = useServerQuery(() => api.chat.list({ limit: 50, offset, archived: archived ? 'true' : 'false' }), 'threads:' + offset + ':' + archived, !!user);
  const people = useServerQuery(() => api.search({ q: search.trim(), limit: 20 }), 'message-people:' + search, !!user && newChat && !!search.trim());
  useEffect(() => { if (!user) return; const timer = setInterval(() => { if (AppState.currentState === 'active') threads.refresh(); }, 15000); return () => clearInterval(timer); }, [user?.id, offset, archived]);
  const visible = rows(threads.data).filter(item => `${item.participant?.name || ''} ${item.lastMessage?.body || ''}`.toLowerCase().includes(search.toLowerCase()));
  const menu = () => showDialog('Messages', undefined, [
    { text: 'New message', onPress: () => router.push('/new-message' as any) },
    { text: archived ? 'Show inbox' : 'Archived chats', onPress: () => { setArchived(value => !value); setOffset(0); setNewChat(false); setSearch(''); } },
    { text: 'Cancel', style: 'cancel' },
  ]);
  const conversationOptions = (conversation: any) => showDialog(conversation.participant?.name || 'Conversation', undefined, [
    { text: archived ? 'Move to inbox' : 'Archive chat', onPress: () => void live.perform(() => api.chat.settings(conversation.id, { archived: !archived })).then(() => threads.refresh()) },
    { text: 'Delete chat for me', style: 'destructive', onPress: () => showDialog('Delete this chat?', 'This clears the conversation only from your account. The other person keeps their messages.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete for me', style: 'destructive', onPress: () => void live.perform(() => api.chat.settings(conversation.id, { clear: true, hide: true })).then(() => threads.refresh()) },
    ]) },
    { text: 'Cancel', style: 'cancel' },
  ]);
  return <View style={{ flex: 1 }}><Page title={newChat ? 'New message' : archived ? 'Archived chats' : 'Messages'} right={<Pressable accessibilityLabel="Message options" onPress={menu} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="ellipsis-vertical" size={23} color={colors.text}/></Pressable>}>
    <Member><View style={{ gap: 14 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, backgroundColor: colors.surfaceSecondary, paddingHorizontal: 13 }}><Ionicons name="search-outline" size={20} color={colors.textMuted}/><TextInput accessibilityLabel={newChat ? 'Search people to message' : 'Search conversations'} value={search} onChangeText={setSearch} placeholder={newChat ? 'Find a person…' : 'Search messages…'} placeholderTextColor={colors.textMuted} style={{ flex: 1, height: 48, color: colors.text }}/></View>
      {newChat ? <>{!search.trim() ? <GText tone="muted">Search for someone to start a private conversation.</GText> : <QueryState query={people}>{rows(people.data?.people).map(person => <Pressable key={person.id} onPress={() => { void live.perform(() => api.chat.open(person.id)).then(chat => { if (chat) router.push({ pathname: '/chat', params: { id: chat.id, userId: person.id } }); }); }}><Card><View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><Avatar uri={person.avatarUrl} name={person.name} size={48}/><GText weight="bold">{person.name}</GText></View></Card></Pressable>)}</QueryState>}</> : <><Pressable accessibilityLabel={archived ? 'Show inbox' : 'Show archived chats'} onPress={() => { setArchived(value => !value); setOffset(0); setSearch(''); }} style={{ alignSelf: 'flex-start', flexDirection: 'row', gap: 7, alignItems: 'center', paddingVertical: 6 }}><Ionicons name={archived ? 'chatbubbles-outline' : 'archive-outline'} size={18} color={colors.textMuted}/><GText tone="muted" style={{ fontSize: 13 }}>{archived ? 'Back to inbox' : 'Archived chats'}</GText></Pressable><QueryState query={threads}>{visible.length ? visible.map(t => <Pressable key={t.id} onLongPress={() => conversationOptions(t)} delayLongPress={350} onPress={() => router.push({ pathname: '/chat', params: { id: t.id, userId: t.participant.id } })}><Card><View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}><Avatar uri={t.participant.avatarUrl} name={t.participant.name} size={52}/><View style={{ flex: 1, gap: 5 }}><GText weight="bold">{t.participant.name}</GText><GText numberOfLines={1}>{t.lastMessage?.body || (t.lastMessage?.attachment ? 'Attachment' : 'Start a conversation')}</GText></View>{t.unreadCount > 0 ? <View style={{ backgroundColor: '#E54761', padding: 7, borderRadius: 20 }}><GText tone="white">{t.unreadCount}</GText></View> : null}</View></Card></Pressable>) : <GText tone="muted">{archived ? 'No archived chats.' : 'No conversations found.'}</GText>}</QueryState>{rows(threads.data).length >= 50 ? <Pressable onPress={() => setOffset(value => value + 50)} style={{ alignSelf: 'center', padding: 12 }}><GText weight="bold">Show older conversations</GText></Pressable> : null}</>}
    </View></Member>
  </Page>{!newChat ? <Pressable accessibilityRole="button" accessibilityLabel="New message" onPress={() => router.push('/new-message' as any)} style={{ position: 'absolute', right: 20, bottom: 28, width: 60, height: 60, borderRadius: 20, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', elevation: 6 }}><MaterialCommunityIcons name="message-plus-outline" size={28} color="#fff"/></Pressable> : null}</View>;
}
const activityStyles = StyleSheet.create({
  headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  unreadDot: { width: 8, height: 8, borderRadius: 4 },
  empty: { alignItems: 'center', paddingVertical: 32, gap: 8 },
});
export { ChatPage } from './chat-page';

function activityText(n:any){const d=object(n.data);const text:Record<string,string>={welcome:'Welcome to Gleenc', 'email-verified':'Your email has been verified', 'tier-approved':'Your verification level has been updated', 'verification-submitted':'Your verification documents are under review',like:'liked your post',comment:'commented on your post',follow:'started following you',reshare:'reshared your product',offer:'sent you a price offer','offer-answer':d.status==='accepted'?'accepted your price offer':'responded to your price offer',sale:'placed an order',order:'Your order payment is confirmed',payment:'Your payment status has changed',wallet:'Your wallet has been updated',delivery:({available:'Your seller confirmed product availability',unavailable:'Your seller reported a stock problem',packed:'Your product is packed',dispatched:'Your package is on the way',arrived:'Your package has arrived',awaiting_confirmation:'Have you received your product? Confirm Yes or No',pickup_denied:'The buyer reported non-receipt',confirmed:'Your delivery handover has been verified'} as Record<string,string>)[d.status] || 'Your delivery status has changed','delivery-confirmed':'confirmed receipt of a package',message:'sent you a message',review:'reviewed your product',issue:'reported an order issue','issue-reply':'responded to your order issue',refund:'Your refund status has changed',mention:'mentioned you in a post',collaboration:'added you as a collaborator',collaboration_invite:'invited you to follow them and collaborate',social_comment:'commented on your social post',social_reply:'replied to your comment',story_like:'liked your story',verification:'Seller verification: '+(d.decision==='approve'?'approved':d.decision==='needs_changes'?'changes needed':d.decision==='reject'?'not approved':'updated')};return n.title||text[n.kind]||'Your account activity has been updated';}
