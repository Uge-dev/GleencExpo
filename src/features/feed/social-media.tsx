import { useRef, useState } from 'react';
import { FlatList, Image, Modal, Pressable, StatusBar, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '@/hooks/use-app-theme';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GText } from '@/components/gleenc/text';
import { VideoSurface } from './video-surface';

type Media = { kind: string; url: string };
export function SocialMedia({ media, active = true, views = 0, onSwipeLeft, inset = 20 }: { media: Media[]; active?: boolean; views?: number; onSwipeLeft?: () => void; inset?: number }) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const cardWidth = width - inset;
  const [index, setIndex] = useState(0);
  const [fullIndex, setFullIndex] = useState<number | null>(null);
  const [muted, setMuted] = useState(true);
  const [viewerHeight, setViewerHeight] = useState(0);
  const startX = useRef(0);
  const viewerOpen = useRef(false);
  const reopenAfter = useRef(0);
  const closeViewer = () => { viewerOpen.current = false; reopenAfter.current = Date.now() + 500; setFullIndex(null); };
  const poster = media.find(item => item.kind === 'image')?.url || '';
  if (!media.length) return null;
  return <>
    <View onTouchStart={event => { startX.current = event.nativeEvent.pageX; }} onTouchEnd={event => { if (media.length === 1 && startX.current - event.nativeEvent.pageX > 80) onSwipeLeft?.(); }} style={{ width: cardWidth, height: Math.min(cardWidth, 430), backgroundColor: colors.surface }}>
      <FlatList data={media} horizontal pagingEnabled nestedScrollEnabled showsHorizontalScrollIndicator={false}
        keyExtractor={(item, position) => item.url + position}
        getItemLayout={(_, position) => ({ length: cardWidth, offset: cardWidth * position, index: position })}
        onMomentumScrollEnd={event => setIndex(Math.min(media.length - 1, Math.max(0, Math.round(event.nativeEvent.contentOffset.x / cardWidth))))}
        renderItem={({ item, index: position }) => <Pressable accessibilityLabel={`Open media ${position + 1} of ${media.length}`} onPress={() => { if (Date.now() < reopenAfter.current) return; viewerOpen.current = true; setFullIndex(position); }} style={{ width: cardWidth, height: Math.min(cardWidth, 430) }}>
          {item.kind === 'video' ? <><VideoSurface uri={item.url} poster={poster} active={active && fullIndex === null && index === position} muted={muted}/><Pressable accessibilityRole="button" accessibilityLabel={muted ? 'Unmute social video' : 'Mute social video'} onPress={() => setMuted(value => !value)} style={{ position: 'absolute', bottom: 11, left: 11, width: 39, height: 39, borderRadius: 20, backgroundColor: '#0009', alignItems: 'center', justifyContent: 'center' }}><Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={19} color="#fff"/></Pressable></> : <Image source={{ uri: item.url }} style={StyleSheet.absoluteFill} resizeMode="contain"/>}
        </Pressable>}/>
      {media.length > 1 ? <View pointerEvents="none" style={styles.counter}><GText tone="white" style={{ fontSize: 11 }}>{index + 1} / {media.length}</GText></View> : null}
      <View pointerEvents="none" style={styles.views}><Ionicons name="play" size={13} color="#ddd"/><GText style={{ color: '#ddd', fontSize: 11 }}>{views} Views</GText></View>
    </View>
    <Modal visible={fullIndex !== null} animationType="fade" onRequestClose={closeViewer}>
      <SafeAreaView edges={['top', 'bottom']} style={[styles.full, { backgroundColor: colors.background }]}><StatusBar hidden={false} barStyle={colors.background === '#000000' ? 'light-content' : 'dark-content'}/>
        <View style={{ minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14 }}><Pressable accessibilityLabel="Close media viewer" onPress={closeViewer} style={styles.close}><Ionicons name="arrow-back" size={25} color={colors.text}/></Pressable><GText weight="bold">{(fullIndex ?? 0) + 1} / {media.length}</GText></View>
        <View style={{ flex: 1 }} onLayout={event => setViewerHeight(event.nativeEvent.layout.height)}><FlatList key={fullIndex === null ? 'closed' : 'open'} data={media} horizontal pagingEnabled initialScrollIndex={fullIndex ?? 0} showsHorizontalScrollIndicator={false}
          keyExtractor={(item, position) => item.url + position}
          getItemLayout={(_, position) => ({ length: width, offset: width * position, index: position })}
          onMomentumScrollEnd={event => { if (viewerOpen.current) setFullIndex(Math.min(media.length - 1, Math.max(0, Math.round(event.nativeEvent.contentOffset.x / width)))); }}
          renderItem={({ item, index: position }) => <View style={{ width, height: viewerHeight, justifyContent: 'center' }}>
            {item.kind === 'video' ? <><VideoSurface uri={item.url} poster={poster} active={fullIndex === position} muted={muted} fit="contain"/><Pressable accessibilityLabel={muted ? 'Unmute video' : 'Mute video'} onPress={() => setMuted(value => !value)} style={{ position: 'absolute', left: 18, bottom: 20, width: 46, height: 46, borderRadius: 23, backgroundColor: '#0009', alignItems: 'center', justifyContent: 'center' }}><Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={23} color="#fff"/></Pressable></> : <Image source={{ uri: item.url }} style={{ width, height: viewerHeight }} resizeMode="contain"/>}
          </View>}/>
        </View>
      </SafeAreaView>
    </Modal>
  </>;
}
const styles = StyleSheet.create({
  counter: { position: 'absolute', top: 12, right: 12, backgroundColor: '#0009', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 12 },
  views: { position: 'absolute', bottom: 12, right: 12, backgroundColor: '#0007', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 4 },
  full: { flex: 1, backgroundColor: '#050505' },
  close: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  fullCounter: { position: 'absolute', bottom: 28, alignSelf: 'center', backgroundColor: '#0009', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20 },
});
