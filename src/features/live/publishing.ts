import {durationLabel,durationMinutes} from '@/features/forms/date-time-values';
import {stateOnlyRestriction} from './delivery-location';
import * as Crypto from 'expo-crypto';
import { api, readSession } from '@/services/api';
import type { Product, ProductInput, Ordering } from '@/services/gleenc-api';
import { categoryById, CATEGORIES } from '@/features/create/catalog';
import { blankDraft, type ProductDraft } from '@/features/create/model';
import { defaultPlan } from '@/features/marketplace/domain';
import { uploadFile } from './media';
import { naira } from '@/features/marketplace/domain';
const cached = new Map<string, string>();
async function mediaId(owner: string, uri: string, name: string, type: string, kind: string, existing?: string) {
    if (existing?.startsWith('media_'))
        return existing;
    const key = owner + '\0' + kind + '\0' + uri;
    const known = cached.get(key);
    if (known)
        return known;
    const result = await uploadFile(uri, name, type, kind);
    cached.set(key, result.id);
    return result.id;
}
export async function publishDraft(d: ProductDraft, publication: 'draft' | 'publish' | 'schedule', onProgress?: (message: string) => void) {
    if (d.productType === 'digital')
        throw new Error('Digital listings are unavailable. Create a physical product instead.');
    const expectedSession = await readSession();
    const assertSession = async () => {
        if (expectedSession && (await readSession())?.sessionId !== expectedSession.sessionId)
            throw new Error('Your account changed. Reopen this draft from the correct account.');
    };
    const variantIds=await Promise.all(d.variants.map(async v=>v.serverId||'variant-'+(await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,JSON.stringify(Object.entries(v.labels).sort(([a],[b])=>a.localeCompare(b))))).slice(0,32)));
    const images = [] as string[];
    let uploadedPhotos = 0;
    for (let offset = 0; offset < d.images.length; offset += 3) {
        await assertSession();
        const batch = await Promise.all(d.images.slice(offset, offset + 3).map(image => mediaId(d.ownerId, image.uri, 'product.jpg', 'image/jpeg', 'image', image.id).then(id => {
            uploadedPhotos += 1;
            onProgress?.(`Uploaded photo ${uploadedPhotos} of ${d.images.length}…`);
            return id;
        })));
        images.push(...batch);
    }
    if (d.presentation === 'video' && d.videoUri) onProgress?.('Uploading your video…');
    await assertSession();
    const video = d.presentation === 'video' && d.videoUri ? await mediaId(d.ownerId, d.videoUri, 'product.mp4', 'video/mp4', 'video', d.videoUri === d.serverVideoUri ? d.serverVideoId : undefined) : null;
    const files = [...(d.serverFileIds || []).filter(id => d.digital?.files.some(file => file.id === id))] as string[];
    for (const file of d.digitalFiles || []) {
        await assertSession();
        onProgress?.('Uploading your digital file…');
        files.push(await mediaId(d.ownerId, file.uri, file.name, file.mime, 'digital', file.id));
    }
    const p = d.orderingPlan;
    const ordering: Ordering | undefined = p ? {
        groups: p.groups, format: ({ item: 'single', pack: 'fixed_pack', menu: 'menu', extras: 'pack_extras' } as const)[p.mode], unit: p.unit, components: p.components.filter(c => c.available).map(c => ({ id: c.id, name: c.name, group: c.group, unit: c.unit, unitDescription: c.description, priceKobo: c.priceKobo, stock: c.stock, min: c.min, max: c.max, required: c.min > 0, ...(c.photoId ? { photoId: c.photoId } : {}) })),
        packagingKobo: p.packagingKobo, preparationMinutes:durationMinutes(p.preparation), orderingHours: p.hours, ingredients: p.ingredients, allergens: p.allergens.split(',').map(s => s.trim()).filter(Boolean), pickup: d.pickup, delivery: d.localDelivery || d.interstate,
    } : { format: 'single', unit: 'piece', pickup: d.pickup, delivery: d.localDelivery || d.interstate };
    const body: ProductInput = { clientDraftId: d.id, name: d.name.trim(), description: d.description.trim(), category: categoryById(d.categoryId)?.name || 'General', priceKobo: p ? p.baseKobo : naira(d.basePrice || '0'), stock: Number(d.baseStock || p?.stock || 0), kind: d.productType || 'physical', presentation: d.presentation, mediaIds: video ? [...images, video] : images, imageAiUse: d.images.map((image, index) => ({ mediaId: images[index], use: image.aiUse || 'none' })), ...(video && images[0] ? { posterId: images[0] } : {}), fileIds: files, licence: d.digital?.licenceText || d.digital?.licence || 'Personal use', attributes: { ...d.attributes, ...(d.sellerSku ? { sellerSku: d.sellerSku } : {}), ...(d.digital ? { digitalLicence: d.digital.licence, digitalVersion: d.digital.version, digitalRequirements: d.digital.requirements } : {}), ...(d.subcategory ? { subcategory: d.subcategory } : {}), ...(d.shortDescription ? { shortDescription: d.shortDescription } : {}), ...(d.pickupArea ? { pickupArea: d.pickupArea } : {}), ...(d.dispatchArea ? { dispatchArea: d.dispatchArea } : {}), ...(d.handling ? { handling: d.handling } : {}), ...(d.deliveryTime ? { preparation: d.deliveryTime } : {}) },
        variants: d.variants.map((v, i) => ({ id: variantIds[i], labels: v.labels, sku: v.sku, size: v.labels.Size || '', color: v.labels.Color || '', ...(d.colorHex[v.labels.Color] ? { colorHex: d.colorHex[v.labels.Color] } : {}), priceKobo: naira(v.price || d.basePrice || '0'), stock: Number(v.stock || d.baseStock || 0), photoIds: d.images.filter(image => image.color === v.labels.Color).map(image => images[d.images.indexOf(image)]).filter(Boolean) })), ordering, offersEnabled: p?.allowOffers ?? true, minimumOfferPercent: p?.minimumPercent ?? 80, ...(d.serverDeliveryRestriction?.length || d.serverDeliveryRestriction == null ? {deliveryRestriction:stateOnlyRestriction(d.serverDeliveryRestriction)} : {}), reshareEnabled: d.serverReshareEnabled??true, affiliateCommissionPercent: d.serverReshareEnabled===false?0:d.serverAffiliateCommissionPercent??0, returnPolicyType: d.serverReturnPolicyType || 'standard', returnDays: d.serverReturnPolicyType === 'perishable' ? 0 : d.serverReturnDays??7, ...(d.localDelivery ? { deliveryKobo: naira(d.localFee || '0') } : {}), publication, ...(publication === 'schedule' && d.scheduledAt ? { publishAt: new Date(d.scheduledAt).toISOString() } : {}), ...(d.catalogueId ? { catalogueId: d.catalogueId } : {}) };
    await assertSession();
    onProgress?.(publication === 'draft' ? 'Syncing your draft…' : publication === 'schedule' ? 'Saving your schedule…' : 'Publishing your product…');
    return api.products.save(body, d.publishedId);
}
export function productDraft(product: Product, ownerId: string): ProductDraft {
    const d = blankDraft(ownerId), ordering = product.ordering, category = product.category;
    // The existing editor's category resolver supports the original category IDs.
    const match = CATEGORIES.find(c => c.name === category || c.id === category)?.id;
    const files = (product as any).files || [];
    const allImages:import('@/features/create/model').ProductImage[] = product.media.filter(m => m.kind === 'image').map((m, i) => ({ id: m.id || 'existing-' + i, uri: m.url, color:(product.variants||[]).find(v=>v.photoIds?.includes(m.id||''))?.color||'', aiUse: product.imageAiUse?.find(entry => entry.mediaId === m.id)?.use || m.aiUse || 'none' })).concat(product.posterUrl && product.posterId ? [{ id: product.posterId, uri: product.posterUrl, color: '', aiUse: product.imageAiUse?.find(entry => entry.mediaId === product.posterId)?.use || 'none' }] : []).concat((product.variants||[]).flatMap(v=>(v.photoUrls||[]).map((uri,index)=>({id:v.photoIds?.[index]||'existing-variant-'+v.id+'-'+index,uri,color:v.color||'',aiUse:'none' as const}))));
    return { ...d, publishedId: product.id, serverDeliveryRestriction:stateOnlyRestriction(product.deliveryRestriction), serverReturnDays:product.returnDays,serverReturnPolicyType:product.returnPolicyType || 'standard',serverReshareEnabled:product.reshareEnabled,serverAffiliateCommissionPercent:product.affiliateCommissionPercent??0,colorHex:Object.fromEntries((product.variants||[]).filter(v=>v.colorHex&&v.color).map(v=>[v.color!,v.colorHex!])),serverFileIds: product.fileIds, serverVideoId: product.media.find(m => m.kind === 'video')?.id, serverVideoUri: product.media.find(m => m.kind === 'video')?.url, serverPosterId: product.posterId, ...(product.kind === 'digital' ? { digital: { files: files.map((f: any) => ({ id: f.id, name: f.name, bytes: f.bytes, mime: f.mimeType })), licence: (product.attributes?.digitalLicence === 'commercial' ? 'commercial' : 'personal') as 'personal' | 'commercial', licenceText: product.licence || '', version: product.attributes?.digitalVersion || '1.0', requirements: product.attributes?.digitalRequirements || '' } } : {}), categoryId: match || category.toLowerCase(), subcategory: product.attributes?.subcategory || 'Other', name: product.name, shortDescription: product.attributes?.shortDescription || product.description.slice(0, 160), description: product.description, presentation: product.presentation || 'image', productType: product.kind || 'physical', basePrice: String(product.priceKobo / 100), baseStock: String(product.stock), pickupArea: product.attributes?.pickupArea || '', dispatchArea: product.attributes?.dispatchArea || '', deliveryTime: product.attributes?.preparation || '', handling: product.attributes?.handling || '', attributes: product.attributes || {}, images: [...new Map(allImages.map(image=>[image.id,image])).values()], videoUri: product.media.find(m => m.kind === 'video')?.url || '', pickup: ordering?.pickup !== false, localDelivery: ordering?.delivery !== false, localFee: String((product.deliveryKobo || 0) / 100), variants: (product.variants || []).map(v => ({ serverId:v.id,key: Object.entries(v.labels||{...(v.size?{Size:v.size}:{}),...(v.color?{Color:v.color}:{})}).map(([name,value])=>name+':'+value).join('|'), labels: (v as any).labels || { ...(v.size ? { Size: v.size } : {}), ...(v.color ? { Color: v.color } : {}) }, price: String((v.priceKobo ?? product.priceKobo) / 100), stock: String(v.stock), sku: (v as any).sku || '' })), options: ([...new Set((product.variants || []).flatMap(v => Object.keys(v.labels || { ...(v.size ? { Size: v.size } : {}), ...(v.color ? { Color: v.color } : {}) })))].map(name => ({ name: name as import('@/features/create/model').OptionName, values: [...new Set((product.variants || []).map(v => (v.labels || { Size: v.size || '', Color: v.color || '' })[name]).filter(Boolean))] }))),
        ...(ordering && product.kind !== 'digital' ? { orderingPlan: { ...defaultPlan(), mode: ({ single: 'item', fixed_pack: 'pack', menu: 'menu', pack_extras: 'extras' } as const)[ordering.format], unit: ordering.unit || 'piece', baseKobo: product.priceKobo, stock: product.stock, packagingKobo: ordering.packagingKobo || 0, groups: ordering.groups || [], components: (ordering.components || []).map(c => ({ ...c, group: c.group || 'Items', description: c.unitDescription || '', available: true, min: c.min || 0, max: c.max || 99 })), preparation:durationLabel(ordering.preparationMinutes), hours: ordering.orderingHours || '', ingredients: ordering.ingredients || '', allergens: (ordering.allergens || []).join(', '), minimumPercent: product.minimumOfferPercent ?? 80, allowOffers: product.offersEnabled !== false } } : {}), ...(product.publishAt ? { scheduledAt: Date.parse(product.publishAt) } : {}) };
}
