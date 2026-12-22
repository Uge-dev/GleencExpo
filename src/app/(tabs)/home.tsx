import { AppSpinner } from '@/features/experience/app-spinner';
import { useLive } from '@/features/live/state';
import { api } from '@/services/api';
import { useCommunity } from '@/features/community/community-state';
import { useEffect } from 'react';
import { useCallback, useRef, useState } from 'react';
import { FlatList, Pressable, StatusBar, StyleSheet, useWindowDimensions, View, type ViewToken } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GText } from '@/components/gleenc/text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAuth } from '@/hooks/use-auth';
import { FEED, type FeedItem } from '@/features/feed/data';
import { useFeedState } from '@/features/feed/feed-state';
import { ProductPost } from '@/features/feed/product-post';
import { VideoPost } from '@/features/feed/video-post';
import { SocialPost } from '@/features/feed/social-post';
import { primeStoryPreviewCache } from '@/features/stories/story-tray';
import { useVideoPreload } from '@/features/feed/video-surface';
import { FRONTEND_PREVIEW } from '@/config/preview';
const tabs = ['Hot Product', 'Socials', 'Following'] as const;
type FeedTab = (typeof tabs)[number];
export default function Home() {
    const social = useCommunity();
    const live=useLive();
    const viewed=useRef(new Set<string>());
    const { colors, isDark } = useAppTheme();
    const { width } = useWindowDimensions();
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { user, sessionNotice } = useAuth();
    useEffect(() => {
        if (!user?.id || FRONTEND_PREVIEW) return;
        let active = true;
        void api.stories.list({ limit: 100 }).then(result => { if (active) primeStoryPreviewCache(user.id, result.stories); }).catch(() => undefined);
        return () => { active = false; };
    }, [user?.id]);
    const { followed, reshared, cart, catalog, feedLoading, feedLoadingMore, feedError, refreshFeed, loadMoreFeed, setFeedMode } = useFeedState();
    const refreshOnFocus = useRef(refreshFeed);
    refreshOnFocus.current = refreshFeed;
    const [tab, setTab] = useState<FeedTab>('Hot Product');
    const [pageHeight, setPageHeight] = useState(650);
    const [activeId, setActiveId] = useState(FEED[0]?.id ?? '');
    const [screenFocused, setScreenFocused] = useState(true);
    const list = useRef<FlatList<FeedItem>>(null);
    const hasFocusedBefore = useRef(false);
    const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 50 }).current;
    useFocusEffect(useCallback(() => {
        setScreenFocused(true);
        if (hasFocusedBefore.current) void refreshOnFocus.current();
        hasFocusedBefore.current = true;
        return () => setScreenFocused(false);
    }, []));
    const feed = catalog.filter(item => !item.id.startsWith("CAT-"));
    const productFeed = feed.filter(item => item.kind !== 'social').sort((a, b) => b.createdAt - a.createdAt);
    const socialFeed = feed.filter(item => item.kind === 'social');
    const items = tab === 'Socials'
        ? socialFeed
        : tab === 'Following'
            ? (FRONTEND_PREVIEW ? feed.filter(item => followed.includes(item.store) || reshared.includes(item.id)) : [...feed]).sort((a, b) => b.createdAt - a.createdAt)
            : productFeed;
    const current = items.find(item => item.id === activeId) ?? items[0];
    const upcoming = items[items.findIndex(item => item.id === current?.id) + 1];
    const upcomingVideo = upcoming?.kind === 'video' ? upcoming.videoUrl : upcoming?.kind === 'social' ? upcoming.social?.media.find(media => media.kind === 'video')?.url : undefined;
    useVideoPreload(screenFocused ? upcomingVideo : undefined);
    const videoHeader = current?.kind === 'video' && !(tab === 'Following' && !user && !FRONTEND_PREVIEW);
    useEffect(() => {
        const viewId = current?.kind === 'social' ? current.social?.postId : current?.remote?.postId;
        if (!screenFocused || !user?.id || !viewId || viewed.current.has(viewId)) return;
        const timer = setTimeout(() => {
            viewed.current.add(viewId);
            if (FRONTEND_PREVIEW) { if (social.ready && current) social.track(current.id, 'view'); return; }
            const request = current?.kind === 'social' ? api.social.view(viewId) : api.posts.event(viewId, 'view');
            void request.catch(() => viewed.current.delete(viewId));
        }, 2000);
        return () => clearTimeout(timer);
    }, [screenFocused, current?.id, social.ready, user?.id]);
    useEffect(() => {
        if (items.length && !items.some(item => item.id === activeId)) setActiveId(items[0].id);
    }, [items, activeId]);
    const navHeight = insets.top + 54;
    // Every item has exactly one viewport of space, regardless of its media type.
    const availableCardHeight = Math.max(0, pageHeight - navHeight - 12);
    const compact = availableCardHeight < 510;
    const onViewable = useRef(({ viewableItems }: {
        viewableItems: ViewToken[];
    }) => {
        const id = (viewableItems[0]?.item as FeedItem | undefined)?.id;
        if (id)
            setActiveId(id);
    }).current;
    function changeTab(next: FeedTab) {
        setTab(next);
        setFeedMode(next === 'Socials' ? 'social' : next === 'Following' ? 'following' : 'hot');
        const first = next === 'Socials'
            ? socialFeed[0]
            : next === 'Following'
                ? (FRONTEND_PREVIEW ? feed.find(item => followed.includes(item.store) || reshared.includes(item.id)) : feed[0])
                : productFeed[0];
        setActiveId(first?.id ?? '');
        list.current?.scrollToOffset({ offset: 0, animated: false });
    }
    return (<View style={[styles.screen, { backgroundColor: colors.background }]}>
      <StatusBar translucent backgroundColor="transparent" barStyle={videoHeader ? 'light-content' : isDark ? 'light-content' : 'dark-content'}/>
      {tab === 'Following' && !user && !FRONTEND_PREVIEW ? (<View style={styles.empty}>
          <GText weight="bold" style={{ fontSize: 20 }}>See your connections</GText>
          <GText tone="muted">Sign in to see posts from people you follow and people following you.</GText>
          <Pressable onPress={() => router.push('/login')} style={[styles.signIn, { backgroundColor: colors.primary }]}><GText tone="white" weight="bold">Sign in</GText></Pressable>
        </View>) : (<View style={styles.viewport} onLayout={event => setPageHeight(event.nativeEvent.layout.height)}>
          <FlatList ref={list} key={tab} data={items} refreshing={!FRONTEND_PREVIEW && feedLoading} onRefresh={() => void refreshFeed()}
            onEndReached={() => { if (!FRONTEND_PREVIEW && !feedError) void loadMoreFeed(); }} onEndReachedThreshold={0.6}
            ListFooterComponent={feedLoadingMore ? <AppSpinner style={{ padding: 16 }} color={colors.text}/> : feedError && items.length ? <Pressable onPress={() => void refreshFeed()} style={{ padding: 20 }}><GText tone="muted">{feedError}</GText><GText weight="bold">Retry</GText></Pressable> : null}
            keyExtractor={item => item.id} showsVerticalScrollIndicator={false} pagingEnabled={tab === 'Hot Product'} removeClippedSubviews={false} initialNumToRender={2} maxToRenderPerBatch={3} windowSize={5} {...(tab === 'Hot Product' ? { getItemLayout: (_: unknown, index: number) => ({ length: pageHeight, offset: pageHeight * index, index }) } : {})} viewabilityConfig={viewabilityConfig} onViewableItemsChanged={onViewable} ListEmptyComponent={<View style={styles.empty}>
              {feedLoading ? <AppSpinner color={colors.text}/> : <>
                <GText weight="bold">{feedError ? 'Could not load posts' : tab === 'Socials' ? 'No social posts yet' : tab === 'Following' ? 'No posts from your connections yet' : 'No products yet'}</GText>
                <GText tone="muted">{feedError || sessionNotice || (tab === 'Following' ? 'Posts from people you follow and people following you will appear here.' : tab === 'Socials' ? 'Social posts from the Gleenc community will appear here.' : 'Published products from this backend will appear here.')}</GText>
                <Pressable onPress={() => void refreshFeed()} style={styles.signIn}><GText weight="bold">Refresh</GText></Pressable>
                <Pressable onPress={() => void loadMoreFeed()}><GText tone="muted">Check more posts</GText></Pressable>
              </>}
            </View>} renderItem={({ item, index }) => (<View style={item.kind === 'social' ? undefined : { height: pageHeight }}>
                {item.kind === 'social' ? <View style={{ paddingTop: index === 0 ? navHeight + 6 : 3 }}><SocialPost item={item} active={screenFocused && activeId === item.id}/></View> : item.kind === 'video' ? (<VideoPost item={item} active={screenFocused && activeId === item.id} height={pageHeight}/>) : (<View style={{ paddingTop: navHeight + 6, paddingBottom: 6 }}>
                    <ProductPost item={item} availableHeight={availableCardHeight} compact={compact}/>
                  </View>)}
              </View>)}/>
        </View>)}
      <View style={[styles.nav, { height: navHeight, paddingTop: insets.top, backgroundColor: videoHeader ? 'rgba(0,0,0,0.30)' : colors.surface, borderBottomColor: videoHeader ? 'transparent' : colors.border }]}>
        <View style={styles.navGroup}>
          {tabs.map(label => (<Pressable key={label} onPress={() => changeTab(label)} style={[styles.navCell, { paddingHorizontal: width < 360 ? 3 : 8 }]} accessibilityLabel={label}>
              <GText weight="bold" numberOfLines={1} style={[styles.navText, { fontSize: width < 360 ? 10 : 12, color: videoHeader ? '#FFFFFF' : tab === label ? colors.primary : colors.text }]}>{label}</GText>
              {tab === label && <View style={[styles.underline, { backgroundColor: videoHeader ? '#FFFFFF' : colors.primary }]}/>}
            </Pressable>))}
          <Pressable onPress={() => router.push('/discover')} style={styles.navIcon} accessibilityLabel="Search products">
            <Ionicons name="search-outline" size={22} color={videoHeader ? '#FFFFFF' : colors.text}/>
          </Pressable>
          <Pressable onPress={() => router.push('/cart')} style={styles.navIcon} accessibilityLabel={`Cart, ${cart.length} products`}>
            <Ionicons name="cart-outline" size={22} color={videoHeader ? '#FFFFFF' : colors.text}/>
            {cart.length > 0 && <View style={[styles.cartBadge, { backgroundColor: colors.primary }]}><GText tone="white" weight="bold" style={{ fontSize: 9 }}>{cart.length}</GText></View>}
          </Pressable>
        </View>
      </View>
    </View>);
}
const styles = StyleSheet.create({
    screen: { flex: 1 }, viewport: { flex: 1 },
    nav: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10, borderBottomWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
    navGroup: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', maxWidth: '100%', gap: 3 },
    navCell: { minWidth: 0, height: 46, alignItems: 'center', justifyContent: 'center' },
    navIcon: { width: 38, height: 46, alignItems: 'center', justifyContent: 'center' },
    cartBadge: { position: 'absolute', top: 3, right: 1, minWidth: 14, height: 14, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
    navText: { textAlign: 'center' }, underline: { position: 'absolute', bottom: 2, height: 2, width: 21, borderRadius: 2 },
    empty: { flex: 1, minHeight: 380, alignItems: 'center', justifyContent: 'center', gap: 13, paddingHorizontal: 30 },
    signIn: { marginTop: 8, paddingHorizontal: 22, paddingVertical: 12, borderRadius: 14 },
});
