import { useEffect, useState } from 'react';
import { FlatList, Image, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GText } from '@/components/gleenc/text';
import { FRONTEND_PREVIEW } from '@/config/preview';
import { CATEGORIES } from '@/features/create/catalog';
import { formatPrice } from '@/features/feed/data';
import { mapRemotePost } from '@/features/feed/remote-feed';
import { useFeedState } from '@/features/feed/feed-state';
import { rows, useLive, useServerQuery } from '@/features/live/state';
import { DeliveryFilter, DeliveryPageControls, useDeliveryPaging } from '@/features/live/delivery-filter';
import { deliveryKey, deliveryLabel, deliveryParams, requireDeliveryFilter } from '@/features/live/delivery-location';
import { useAuth } from '@/hooks/use-auth';
import { useAppTheme } from '@/hooks/use-app-theme';
import { VideoSurface } from '@/features/feed/video-surface';
import { api } from '@/services/api';

type ExploreItem = { id: string; name: string; category: string; caption: string; priceKobo: number; image: string; video: string; views: number; store: string; postId?: string; social?: boolean; hashtags?: string[] };
export function ExploreScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { catalog } = useFeedState();
  const [search, setSearch] = useState('');
  const [settledSearch, setSettledSearch] = useState('');
  const [searchScope, setSearchScope] = useState<'All' | 'Accounts' | 'Products' | 'Social' | 'Videos'>('All');
  useEffect(() => { const timer = setTimeout(() => setSettledSearch(search.trim()), 260); return () => clearTimeout(timer); }, [search]);
  const [category, setCategory] = useState('All');
  const [scope, setScope] = useState<'products' | 'social'>('products');
  const [socialFilter, setSocialFilter] = useState<'All' | 'Following' | 'Popular' | 'Recent' | 'Hashtags'>('All');
  const [selectedTag, setSelectedTag] = useState('');
  const {deliveryDestination}=useLive(), {user}=useAuth();
  const locationKey=deliveryKey(deliveryDestination), params=deliveryParams(deliveryDestination);
  const selectedCategory=CATEGORIES.find(item=>item.name===category);
  const limit=30;
  const feedPaging=useDeliveryPaging((user?.id || 'guest')+':'+locationKey+':'+category);
  const searchPaging=useDeliveryPaging((user?.id || 'guest')+':'+locationKey+':'+settledSearch);
  const feed=useServerQuery(async()=>requireDeliveryFilter(await api.feed({limit,offset:feedPaging.offset,...params,...(category==='All'?{}:{category,categoryAlias:selectedCategory?.id || category})}),deliveryDestination),
    'explore-feed:'+locationKey+':'+category+':'+feedPaging.offset,!FRONTEND_PREVIEW && scope==='products' && !settledSearch);
  const results=useServerQuery(async()=>requireDeliveryFilter(await api.search({q:settledSearch,limit,offset:searchPaging.offset,...params}),deliveryDestination),
    'explore-search:'+settledSearch+':'+locationKey+':'+searchPaging.offset,!FRONTEND_PREVIEW && !!settledSearch);
  const socialFeed = useServerQuery(() => api.social.feed({ limit: 100, filter: socialFilter.toLowerCase(), ...(search.trim() ? { q: search.trim() } : {}) }), 'explore-social:' + socialFilter + ':' + search, !FRONTEND_PREVIEW && scope === 'social');
  const productItems: ExploreItem[] = FRONTEND_PREVIEW
    ? catalog.filter(item => !item.id.startsWith('CAT-') && item.kind !== 'social').map(item => ({ id: item.id, name: item.name, category: item.category, caption: item.description || '', priceKobo: item.priceKobo, image: item.image, video: item.videoUrl || '', views: item.views, store: item.store }))
    : [
      ...rows(feed.data?.posts).filter(post => post.product?.id).map(post => ({ id: post.product.id, name: post.product.name, category: post.product.category || '', caption: post.caption || '', priceKobo: mapRemotePost(post)?.priceKobo ?? post.product.priceKobo ?? 0, image: post.product.posterUrl || post.product.media?.find((media: any) => media.kind === 'image')?.url || '', video: post.product.media?.find((media: any) => media.kind === 'video')?.url || '', views: post.counts?.viewCount || 0, store: post.product.storeName || '', postId: post.id })),
      ...(search.trim() ? rows(results.data?.products).map(product => ({ id: product.id, name: product.name, category: product.category || '', caption: product.description || '', priceKobo: product.priceKobo || 0, image: product.posterUrl || product.media?.find((media: any) => media.kind === 'image')?.url || '', video: product.media?.find((media: any) => media.kind === 'video')?.url || '', views: product.viewCount || 0, store: product.storeName || '' })) : []),
    ];
  const socialItems: ExploreItem[] = FRONTEND_PREVIEW
    ? catalog.filter(item => item.kind === 'social').map(item => ({ id: item.id, name: '', category: 'Social', caption: item.description || '', priceKobo: 0, image: item.image, video: item.videoUrl || '', views: item.views, store: item.store, social: true }))
    : rows(socialFeed.data?.posts).map(post => { const first = post.media?.[0]; return { id: post.id, name: '', category: 'Social', caption: `${post.caption || ''} ${post.quoteText || ''} ${(post.hashtags || []).join(' ')}`, priceKobo: 0, image: first?.kind === 'image' ? first.url : '', video: first?.kind === 'video' ? first.url : '', views: post.counts?.views || 0, store: post.author?.name || '', social: true, hashtags: post.hashtags || [] }; });
  const tags = [...new Set(socialItems.flatMap(item => item.hashtags || []))].slice(0, 20);
  const seen = new Set<string>();

  const filtered = (scope === 'products' ? productItems : socialItems).filter(item => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return (scope === 'social' || category === 'All' || item.category.toLowerCase() === category.toLowerCase() || item.category.toLowerCase() === selectedCategory?.id.toLowerCase()) && (scope !== 'social' || socialFilter !== 'Hashtags' || !selectedTag || item.hashtags?.includes(selectedTag)) && `${item.name} ${item.category} ${item.store} ${item.caption}`.toLowerCase().includes(search.toLowerCase());
  });
  const searchBar = <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surfaceSecondary, borderRadius: 16, paddingHorizontal: 14 }}><Ionicons name="search-outline" size={21} color={colors.textMuted}/><TextInput accessibilityLabel="Search Gleenc" maxLength={100} value={search} onChangeText={setSearch} placeholder="Search people, products, posts, videos or tags" placeholderTextColor={colors.textMuted} returnKeyType="search" style={{ flex: 1, height: 50, color: colors.text }}/>{search ? <Pressable accessibilityLabel="Clear search" onPress={() => setSearch('')}><Ionicons name="close-circle" size={20} color={colors.textMuted}/></Pressable> : null}</View>;
  const header = <View style={{ gap: 16, paddingBottom: 20 }}>
    <View style={{ flexDirection: 'row', gap: 8 }}>{([['products', 'Products'], ['social', 'Trending Social Posts']] as const).map(([value, label]) => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: scope === value }} onPress={() => { setScope(value); setCategory('All'); }} style={{ paddingHorizontal: 15, minHeight: 42, justifyContent: 'center', borderRadius: 22, backgroundColor: scope === value ? colors.text : colors.surfaceSecondary }}><GText weight="bold" style={{ color: scope === value ? colors.background : colors.text }}>{label}</GText></Pressable>)}</View>
    {searchBar}
    {scope === "products" && !FRONTEND_PREVIEW ? <DeliveryFilter/> : null}
    {scope === 'social' ? <><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{(['All', 'Following', 'Popular', 'Recent', 'Hashtags'] as const).map(label => <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: socialFilter === label }} onPress={() => { setSocialFilter(label); setSelectedTag(''); }} style={{ paddingHorizontal: 14, minHeight: 38, justifyContent: 'center', borderRadius: 20, backgroundColor: socialFilter === label ? colors.primary : colors.surfaceSecondary }}><GText weight="bold" style={{ color: socialFilter === label ? '#fff' : colors.text, fontSize: 12 }}>{label}</GText></Pressable>)}</ScrollView>{socialFilter === 'Hashtags' && tags.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{tags.map(tag => <Pressable key={tag} onPress={() => setSelectedTag(value => value === tag ? '' : tag)} style={{ paddingHorizontal: 12, minHeight: 34, justifyContent: 'center', borderRadius: 17, backgroundColor: selectedTag === tag ? colors.text : colors.surfaceSecondary }}><GText style={{ color: selectedTag === tag ? colors.background : colors.text, fontSize: 12 }}>{tag}</GText></Pressable>)}</ScrollView> : null}</> : null}
    {scope === 'products' ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 9 }}>{['All', ...CATEGORIES.map(item => item.name)].map(label => <Pressable key={label} onPress={() => setCategory(label)} style={{ paddingHorizontal: 15, minHeight: 38, borderRadius: 20, justifyContent: 'center', backgroundColor: category === label ? colors.text : colors.surfaceSecondary }}><GText weight="bold" style={{ fontSize: 12, color: category === label ? colors.background : colors.text }}>{label}</GText></Pressable>)}</ScrollView> : null}
    {scope === 'products' ? <><GText weight="bold" style={{ fontSize: 18 }}>{search ? 'Product search results' : category === 'All' ? 'Discover products' : category}</GText><GText tone="muted" style={{ fontSize: 12 }}>{filtered.length} products shown</GText></> : null}
  </View>;
  if (search.trim() && !FRONTEND_PREVIEW) {
    const people = rows(results.data?.people);
    const products = rows(results.data?.products);
    const productNext=results.data?.productsNextOffset ?? (results.data?.productsNextOffset === undefined && products.length===limit ? searchPaging.offset+limit : null);
    const searchNext=searchScope==="Products" ? productNext : productNext ?? ((rows(results.data?.people).length===limit || rows(results.data?.socialPosts).length===limit) ? searchPaging.offset+limit : null);
    const socialPosts = rows(results.data?.socialPosts);
    const videos = rows(results.data?.videos);
    const sections = [
      { label: 'Accounts', entries: people, kind: 'account' },
      { label: 'Products', entries: products, kind: 'product' },
      { label: 'Social posts', entries: socialPosts, kind: 'social' },
      { label: 'Videos', entries: videos, kind: 'video' },
    ].filter(section => searchScope === 'All' || section.label.toLowerCase().startsWith(searchScope.toLowerCase()));
    const searchRows = sections.flatMap(section => section.entries.length ? [{ kind: 'heading', label: section.label }, ...section.entries.map((entry: any) => ({ kind: section.kind, entry }))] : []);
    return <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ paddingHorizontal: 14, paddingTop: 10, gap: 12 }}>
        {searchBar}
        <DeliveryFilter/>
        <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 8 }}>
          {(['All', 'Accounts', 'Products', 'Social', 'Videos'] as const).map(label => <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: searchScope === label }} onPress={() => setSearchScope(label)} style={{ paddingHorizontal: 14, minHeight: 36, borderRadius: 18, justifyContent: 'center', backgroundColor: searchScope === label ? colors.text : colors.surfaceSecondary }}><GText weight="bold" style={{ color: searchScope === label ? colors.background : colors.text, fontSize: 12 }}>{label}</GText></Pressable>)}
        </ScrollView>
      </View>
      <FlatList data={searchRows} keyboardShouldPersistTaps="handled" keyExtractor={(row: any, index) => `${row.kind}:${row.entry?.id || row.label}:${index}`} contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 30 }} ListFooterComponent={<DeliveryPageControls offset={searchPaging.offset} nextOffset={searchNext} onChange={searchPaging.go} limit={limit}/>} ListEmptyComponent={<GText tone="muted" style={{ padding: 24, textAlign: 'center' }}>{results.loading || settledSearch !== search.trim() ? 'Searching…' : results.error || (deliveryDestination && searchScope==="Products" ? "No matching products deliver to "+deliveryLabel(deliveryDestination) : 'No public results match your search.')}</GText>} renderItem={({ item }: { item: any }) => {
        if (item.kind === 'heading') return <GText weight="bold" style={{ fontSize: 17, marginTop: 17, marginBottom: 8 }}>{item.label}</GText>;
        const entry = item.kind === 'video' ? item.entry.product || item.entry.post : item.entry;
        const kind = item.kind === 'video' ? item.entry.kind : item.kind;
        const image = kind === 'product' ? entry.posterUrl || entry.media?.find((media: any) => media.kind === 'image')?.url : entry.media?.find((media: any) => media.kind === 'image')?.url;
        const open = () => kind === 'account' ? router.push({ pathname: '/store', params: { userId: entry.id } }) : kind === 'product' ? router.push({ pathname: '/product', params: { productId: entry.id } }) : router.push({ pathname: '/social-detail', params: { id: entry.id } });
        return <Pressable onPress={open} accessibilityRole="button" style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 15, padding: 11, marginBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          {image || entry.avatarUrl ? <Image source={{ uri: kind === 'account' ? entry.avatarUrl : image }} style={{ width: 58, height: 58, borderRadius: kind === 'account' ? 29 : 9, backgroundColor: colors.surfaceSecondary }} resizeMode="cover"/> : <View style={{ width: 58, height: 58, borderRadius: kind === 'account' ? 29 : 9, backgroundColor: colors.surfaceSecondary, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={kind === 'account' ? 'person-outline' : item.kind === 'video' ? 'play-outline' : 'document-text-outline'} size={23} color={colors.textMuted}/></View>}
          <View style={{ flex: 1, gap: 3 }}><GText weight="bold" numberOfLines={1}>{kind === 'account' ? entry.name : kind === 'product' ? entry.name : entry.author?.name || 'Social post'}</GText><GText tone="muted" numberOfLines={2} style={{ fontSize: 12 }}>{kind === 'account' ? `@${entry.username || entry.name}` : kind === 'product' ? entry.description || entry.category : entry.caption || entry.quoteText || 'Video post'}</GText></View>
          <Ionicons name="chevron-forward" size={17} color={colors.textMuted}/>
        </Pressable>;
      }}/>
    </SafeAreaView>;
  }
  return <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}><FlatList data={filtered} numColumns={2} keyExtractor={(item, index) => item.id + ':' + index} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 13, paddingBottom: 28 }} columnWrapperStyle={{ gap: 10 }} ListHeaderComponent={header} ListFooterComponent={scope==='products'&&!FRONTEND_PREVIEW?<DeliveryPageControls offset={feedPaging.offset} nextOffset={feed.data?.nextOffset} onChange={feedPaging.go} limit={limit}/>:null} ListEmptyComponent={<GText tone="muted" style={{ padding:24,textAlign:'center' }}>{scope==='products' && feed.loading ? 'Loading products…' : scope==='products' && feed.error ? feed.error : scope==='products' && deliveryDestination ? 'No products deliver to '+deliveryLabel(deliveryDestination)+' in this category.' : 'No '+(scope==='social'?'social posts':'products')+' match this search yet.'}</GText>} renderItem={({ item }) => <Pressable onPress={() => item.social ? router.push({ pathname: '/social-detail', params: { id: item.id } }) : router.push({ pathname: '/product', params: FRONTEND_PREVIEW ? { id: item.id } : { productId: item.id, postId: item.postId || '' } })} style={{ flex: 1, maxWidth: '49%', marginBottom: 12, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, overflow: 'hidden' }}>
    <View>{item.video ? <View style={{ width: '100%', aspectRatio: .92, overflow: 'hidden' }}><VideoSurface uri={item.video} poster={item.image} active muted/><Pressable accessibilityRole="button" accessibilityLabel="Open video post" onPress={() => item.social ? router.push({ pathname: '/social-detail', params: { id: item.id } }) : router.push({ pathname: '/product', params: FRONTEND_PREVIEW ? { id: item.id } : { productId: item.id, postId: item.postId || '' } })} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}/></View> : item.image ? <Image source={{ uri: item.image }} style={{ width: '100%', aspectRatio: 0.92 }} resizeMode="cover"/> : <View style={{ width: '100%', aspectRatio: 0.92, padding: 15, justifyContent: 'center', backgroundColor: colors.surfaceSecondary }}><GText weight="bold" numberOfLines={7} style={{ color: colors.text, fontSize: 15, lineHeight: 21 }}>{item.caption.trim() || 'A new thought'}</GText><GText tone="muted" numberOfLines={1} style={{ marginTop: 12, fontSize: 11 }}>{item.store}</GText></View>}<View style={{ position: 'absolute', bottom: 8, left: 8, backgroundColor: '#0009', borderRadius: 11, paddingHorizontal: 7, paddingVertical: 4, flexDirection: 'row', alignItems: 'center', gap: 3 }}><Ionicons name="eye-outline" size={12} color="#ddd"/><GText style={{ color: '#ddd', fontSize: 10 }}>{item.views} Views</GText></View></View>
    {item.social ? null : <View style={{ padding: 10, gap: 5 }}><GText weight="bold" numberOfLines={2}>{item.name}</GText><GText tone="muted" numberOfLines={2} style={{ fontSize: 11 }}>{item.caption || item.category}</GText><GText weight="bold">{formatPrice(item.priceKobo)}</GText></View>}
  </Pressable>}/></SafeAreaView>;
}
