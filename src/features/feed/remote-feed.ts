import type { FeedItem } from './data';
import { AppConfig } from '@/constants/config';

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function text(value: unknown): string { return typeof value === 'string' ? value : ''; }
function amount(value: unknown): number { return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0; }
function mediaUrl(value: unknown): string {
  const source = text(value);
  if (!source) return '';
    try {
    const url = new URL(source);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? source : '';
  } catch { return AppConfig.sharedApiBaseUrl.replace(/\/api\/v2$/, '') + (source.startsWith('/') ? source : '/' + source); }
}
export function mapSocialPost(value: unknown): FeedItem | null {
  const post = record(value), author = record(post.author), media = Array.isArray(post.media) ? post.media.map(record) : [], id = text(post.id);
  if (!id || !text(author.id)) return null;
  const resolved = media.map(item => ({ kind: text(item.kind), url: mediaUrl(item.url) })).filter(item => item.url);
  const firstImage = resolved.find(item => item.kind === 'image')?.url || resolved[0]?.url || '';
  return { id, kind: 'social', name: text(post.caption) || 'Social post', priceKobo: 0, image: firstImage, images: resolved.filter(item => item.kind === 'image').map(item => item.url), videoUrl: resolved.find(item => item.kind === 'video')?.url, store: text(author.name), handle: text(author.username) ? '@' + text(author.username) : text(author.name), category: 'Social', description: text(post.caption), likes: amount(record(post.counts).likes), comments: amount(record(post.counts).comments), reshares: amount(record(post.counts).reposts), shares: 0, views: amount(record(post.counts).views), saves: amount(record(post.counts).saves), stock: 0, createdAt: Date.parse(text(post.createdAt)) || 0, social: { postId: id, authorId: text(author.id), avatarUrl: mediaUrl(author.avatarUrl), authorName: text(author.name), viewerLiked: record(post.counts).liked === true, viewerSaved: post.saved === true, viewerFollowing: author.followed === true, hasStory: author.hasStory === true, hasUnseenStory: author.hasUnseenStory === true, media: resolved, collaborators: Array.isArray(post.collaborators) ? post.collaborators.map(item => text(record(item).name)).filter(Boolean) : [], repostedFromId: text(post.repostedFromId), originalAuthorName: text(record(post.originalAuthor).name), originalAuthorId: text(record(post.originalAuthor).id), originalAvatarUrl: mediaUrl(record(post.originalAuthor).avatarUrl), originalUsername: text(record(post.originalAuthor).username), originalHasStory: record(post.originalAuthor).hasStory === true, originalHasUnseenStory: record(post.originalAuthor).hasUnseenStory === true, originalFollowing: record(post.originalAuthor).followed === true, quoteText: text(post.quoteText) } };
}
/** Keep the post identity separate from the original product and seller identities. */
export function mapRemotePost(value: unknown): FeedItem | null {
  const post = record(value), product = record(post.product), author = record(post.author), owner = record(post.originalOwner), counts = record(post.counts);
  const id = text(post.id), productId = text(product.id), name = text(product.name);
  if (!id || !productId || !name || !text(product.ownerId) || !text(author.id)) return null;
  const media = Array.isArray(product.media) ? product.media.map(record) : [];
  const aiImages: FeedItem['aiImages'] = Object.fromEntries(media.filter(m => m.kind === 'image').map(m => [mediaUrl(m.url), { use: m.aiUse === 'generated' || m.aiUse === 'edited' ? m.aiUse : 'none', source: m.aiSource === 'credential' || m.aiSource === 'seller' ? m.aiSource : 'none' }]));
  const images = media.filter(m => m.kind === 'image').map(m => mediaUrl(m.url)).filter(Boolean);
  const videoUrl = mediaUrl(media.find(m => m.kind === 'video')?.url);
  const image = mediaUrl(product.posterUrl) || images[0] || '';
  const base = amount(product.priceKobo);
  const bps = post.commissionMode === "seller_funded" ? 0 : Math.min(1000, amount(post.markupBps));
  const commission = Math.floor(base * bps / 10000);
  const price = base + commission;
  if (!Number.isSafeInteger(price)) return null;
  const time = Date.parse(text(post.createdAt));
  const store = text(product.storeName) || text(owner.name) || 'Seller';
  const ordering = record(product.ordering);
  return {
    id, name, kind: product.presentation === 'video' ? 'video' : 'product',
    priceKobo: price, image, images: images.length ? images : image ? [image] : [], videoUrl, aiImages,
    sellerId: text(product.ownerId), productType: product.kind === 'digital' ? 'digital' : 'physical',
    store, handle: text(author.username) ? '@' + text(author.username).replace(/^@/, '') : text(author.name),
    category: text(product.category), description: text(post.caption) || text(product.description), fullDescription: text(product.description),
    stock: amount(product.stock), createdAt: Number.isFinite(time) ? time : 0,
    likes: amount(counts.likeCount), comments: amount(counts.commentCount), reshares: amount(counts.reshareCount),
    shares: amount(counts.shareCount), views: amount(counts.viewCount), saves: amount(counts.saveCount), priceVersion: amount(product.version),
    shipping: { pickup: ordering.pickup === true, delivery: ordering.delivery === true, interstate: false,
      pickupArea: '', dispatchArea: '', preparation: typeof ordering.preparationMinutes === 'number' ? `${ordering.preparationMinutes} minutes` : '', handling: '', localFeeKobo: amount(product.deliveryKobo) },
    remote: { productId, postId: id, authorId: text(author.id), ownerId: text(product.ownerId),
      authorName: text(author.name), avatarUrl: mediaUrl(author.avatarUrl), viewerLiked: counts.liked === true, viewerFollowing: author.followed === true,viewerReshared:counts.reshared===true,hasStory:author.hasStory===true,hasUnseenStory:author.hasUnseenStory===true,viewerSaved:counts.viewerSaved===true,
      offersEnabled: product.offersEnabled === true, reshareEnabled: product.reshareEnabled !== false && !text(post.originalPostId) && author.id === product.ownerId, orderingFormat: text(ordering.format), markupBps: bps },
  };
}
export function mapRemotePage(value: unknown): { items: FeedItem[]; nextOffset: number | null } {
  const page = record(value);
  if (!Array.isArray(page.posts) || !(page.nextOffset === null || (typeof page.nextOffset === 'number' && Number.isSafeInteger(page.nextOffset) && page.nextOffset >= 0))) {
    throw new Error('The server returned an invalid feed response.');
  }
  return { items: page.posts.map(mapRemotePost).filter((p): p is FeedItem => p !== null), nextOffset: page.nextOffset as number | null };
}
