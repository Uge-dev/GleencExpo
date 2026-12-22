import { useEffect, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '@/services/api';
import { useAppTheme } from '@/hooks/use-app-theme';
import { VideoSurface } from '@/features/feed/video-surface';
import { GText } from './ui';
import { cachePrivateBlob } from './media';

export type AlbumMessage = { id: string; body?: string; createdAt?: string; deleted?: boolean; attachment?: { id: string; kind: string; name?: string } | null };

function AlbumMedia({ item, large = false, active = false }: { item: AlbumMessage; large?: boolean; active?: boolean }) {
  const [uri, setUri] = useState('');
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  useEffect(() => {
    if (!item.attachment?.id || item.deleted) return;
    let mounted = true;
    void api.media.private(item.attachment.id).then(blob => cachePrivateBlob(blob, item.attachment!.id + '-' + (item.attachment!.name || 'media'))).then(value => { if (mounted) setUri(value); }).catch(() => undefined);
    return () => { mounted = false; };
  }, [item.attachment?.id, item.deleted]);
  const video = item.attachment?.kind === 'chat_video';
  const style = large ? { width: width - 32, height: Math.min(520, width * 1.18) } : { width: 74, height: 74 };
  if (item.deleted) return <View style={[style, styles.center, { backgroundColor: colors.surfaceSecondary }]}><Ionicons name="trash-outline" size={22} color={colors.textMuted}/></View>;
  if (!uri) return <View style={[style, styles.center, { backgroundColor: colors.surfaceSecondary }]}><Ionicons name={video ? 'videocam-outline' : 'image-outline'} size={24} color={colors.textMuted}/></View>;
  return video ? <View style={[style, { overflow: 'hidden', borderRadius: 10, backgroundColor: '#111' }]}><VideoSurface uri={uri} poster="" active={large && active} muted={false} paused={!active} loop={false} fit="contain"/>{!large ? <Ionicons name="play-circle" size={30} color="white" style={{ position: 'absolute', top: 22, left: 22 }}/> : null}</View> : <Image source={{ uri }} style={[style, { borderRadius: 10 }]} resizeMode={large ? 'contain' : 'cover'}/>;
}

export function ChatAlbum({ items, mine, onDelete }: { items: AlbumMessage[]; mine: boolean; onDelete: (item: AlbumMessage, action: 'delete' | 'hide') => void }) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(-1);
  const [manage, setManage] = useState<AlbumMessage | null>(null);
  const visible = items.filter(item => !item.deleted);
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={`Open album with ${visible.length} items`} onPress={() => setOpen(true)} style={{ flexDirection: 'row', flexWrap: 'wrap', width: 234, gap: 4 }}>
      {visible.slice(0, 3).map((item, index) => <View key={item.id}><AlbumMedia item={item}/>{index === 2 && visible.length > 3 ? <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: '#0009', borderRadius: 10 }]}><GText weight="bold" style={{ color: 'white', fontSize: 17 }}>+{visible.length - 3}</GText></View> : null}</View>)}
    </Pressable>
    <Modal visible={open} animationType="slide" onRequestClose={() => selected >= 0 ? setSelected(-1) : setOpen(false)}>
      <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 10 }}><Pressable accessibilityLabel="Close album" onPress={() => selected >= 0 ? setSelected(-1) : setOpen(false)}><Ionicons name="arrow-back" size={25} color={colors.text}/></Pressable><GText weight="bold" style={{ fontSize: 18 }}>{selected >= 0 ? `${selected + 1} of ${visible.length}` : `${visible.length} photos and videos`}</GText></View>
        {selected < 0 ? <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
          {visible.map((item, i) => <Pressable key={item.id} onPress={() => setSelected(i)} onLongPress={() => setManage(item)} style={{ backgroundColor: colors.surfaceSecondary, borderRadius: 14, gap: 8, overflow: 'hidden' }}><AlbumMedia item={item} large/><GText style={{ paddingHorizontal: 12, paddingBottom: 12 }}>{item.body || (item.attachment?.kind === 'chat_video' ? 'Video' : '')}</GText></Pressable>)}
        </ScrollView> : <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} contentOffset={{ x: selected * width, y: 0 }} onMomentumScrollEnd={e => setSelected(Math.round(e.nativeEvent.contentOffset.x / width))}>
          {visible.map((item, i) => <View key={item.id} style={{ width, alignItems: 'center', justifyContent: 'center', gap: 18, padding: 16 }}><AlbumMedia item={item} large active={selected === i}/><GText style={{ color: colors.text, textAlign: 'center' }}>{item.body || ''}</GText><Pressable accessibilityLabel="Manage this item" onPress={() => setManage(item)}><Ionicons name="ellipsis-horizontal-circle" size={30} color={colors.text}/></Pressable></View>)}
        </ScrollView>}
        {manage ? <View style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end', backgroundColor: '#0008' }]}><Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close item options" onPress={() => setManage(null)}/><View style={{ backgroundColor: colors.surface, padding: 20, borderTopLeftRadius: 22, borderTopRightRadius: 22, gap: 10 }}><GText weight="bold" style={{ fontSize: 18 }}>Manage this item</GText><Pressable accessibilityLabel="Delete item for me" onPress={() => { onDelete(manage, 'hide'); setManage(null); }} style={{ minHeight: 48, justifyContent: 'center' }}><GText>Delete for me</GText></Pressable>{mine && manage.createdAt && Date.now() - Date.parse(manage.createdAt) <= 48 * 60 * 60 * 1000 ? <Pressable accessibilityLabel="Delete item for everyone" onPress={() => { onDelete(manage, 'delete'); setManage(null); }} style={{ minHeight: 48, justifyContent: 'center' }}><GText style={{ color: colors.error }}>Delete for everyone</GText></Pressable> : null}</View></View> : null}
      </SafeAreaView>
    </Modal>
  </>;
}
const styles = StyleSheet.create({ center: { alignItems: 'center', justifyContent: 'center' } });
