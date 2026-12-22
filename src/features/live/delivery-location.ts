import lgaData from '@/data/nigeria-lgas.json';
export const NIGERIA_LGAS: Record<string,string[]> = lgaData;
export type ProductDeliveryRestriction = {state:string;lgas:string[]}[] | null;
export const PRODUCT_DELIVERY_UNAVAILABLE = 'This product cannot be delivered to your selected area.';
export type DeliveryDestination = { country: string; state: string; city: string; lga?: string };
export const NIGERIAN_STATES = ['Abia','Adamawa','Akwa Ibom','Anambra','Bauchi','Bayelsa','Benue','Borno','Cross River','Delta','Ebonyi','Edo','Ekiti','Enugu','FCT','Gombe','Imo','Jigawa','Kaduna','Kano','Katsina','Kebbi','Kogi','Kwara','Lagos','Nasarawa','Niger','Ogun','Ondo','Osun','Oyo','Plateau','Rivers','Sokoto','Taraba','Yobe','Zamfara'] as const;
const normalize = (value: unknown) => typeof value === 'string' ? value.trim().toLowerCase() : '';
export function canonicalState(country: string, state: string) {
  const name = normalize(state);
  return normalize(country) === 'nigeria' && /^(fct|abuja|federal capital territory)$/.test(name) ? 'fct' : name;
}
export function lgasForState(country:string,state:string):string[] {
  if(normalize(country)!=='nigeria') return [];
  return NIGERIA_LGAS[Object.keys(NIGERIA_LGAS).find(name=>normalize(name)===canonicalState(country,state)) || ''] || [];
}
export function validProductDeliveryRestriction(value:ProductDeliveryRestriction|undefined) {
  if(value==null)return true;
  return value.length>0 && new Set(value.map(v=>v.state)).size===value.length && value.every(v=>Object.hasOwn(NIGERIA_LGAS,v.state) && new Set(v.lgas).size===v.lgas.length && v.lgas.every(lga=>NIGERIA_LGAS[v.state].includes(lga)));
}
export function selectedProductStates(value:ProductDeliveryRestriction|undefined):string[] {
  return NIGERIAN_STATES.filter(state=>value?.some(place=>canonicalState('Nigeria',place.state)===state.toLowerCase()));
}
export function stateOnlyRestriction(value:ProductDeliveryRestriction|undefined):ProductDeliveryRestriction {
  return value==null?null:selectedProductStates(value).map(state=>({state,lgas:[]}));
}
export function restrictionAllows(value:ProductDeliveryRestriction|undefined,address:DeliveryDestination) {
  if(value==null)return true;
  return normalize(address.country)==='nigeria' && value.some(place=>normalize(place.state)===canonicalState(address.country,address.state));
}
export function validDestination(value: DeliveryDestination) {
  return value.country.trim().length >= 2 && value.country.trim().length <= 80 && value.state.trim().length <= 100 && value.city.trim().length <= 100 && (!value.lga || lgasForState(value.country,value.state).some(lga=>normalize(lga)===normalize(value.lga))) &&
    (normalize(value.country) !== 'nigeria' || NIGERIAN_STATES.some(state => canonicalState(value.country, value.state) === state.toLowerCase()));
}
export function deliveryParams(destination: DeliveryDestination | null): Record<string, string> {
  return destination ? { deliveryCountry: destination.country, deliveryState: destination.state, deliveryCity: destination.city, ...(destination.lga ? {deliveryLga:destination.lga} : {}) } : {};
}
export function deliveryKey(destination: DeliveryDestination | null) {
  return destination ? JSON.stringify([destination.country, destination.state, destination.city, destination.lga || '']) : 'all';
}
export function deliveryLabel(destination: DeliveryDestination | null) {
  return destination ? [...new Set([destination.city, destination.lga, destination.state, destination.country].filter(Boolean))].join(', ') : 'All locations';
}
export function requireDeliveryFilter<T extends {deliveryFilterApplied?: boolean}>(response: T, destination: DeliveryDestination | null): T {
  if (destination && response.deliveryFilterApplied !== true) throw new Error('Delivery filters require the updated Gleenc backend. Restart it after applying the delivery discovery update.');
  return response;
}
// Client-side checkout guidance mirrors the server's country/state/city rule.
// The backend still validates every order and calculates any delivery exception fee.
export function deliveryCoverageError(product: {
  deliveryRestriction?: ProductDeliveryRestriction;
  deliveryCoverage?: {worldwide?: boolean; countries?: string[]; states?: string[]; localities?: {state:string;city:string}[]} | null;
  deliveryExtraAreas?: {country:string;state?:string;city?:string}[];
}, address: DeliveryDestination) {
  if(product.deliveryRestriction!=null) return restrictionAllows(product.deliveryRestriction,address) ? '' : PRODUCT_DELIVERY_UNAVAILABLE;
  const country = normalize(address.country || 'Nigeria'), state = canonicalState(country,address.state), city=normalize(address.city);
  if (product.deliveryExtraAreas?.some(place => normalize(place.country) === country && (!normalize(place.state) || canonicalState(country,place.state || '') === state) && (!normalize(place.city) || normalize(place.city) === city))) return '';
  const coverage = product.deliveryCoverage;
  if (!coverage) return 'seller delivery areas are not set';
  if (coverage.worldwide) return '';
  if (!coverage.countries?.some(c => normalize(c) === country)) return 'unavailable in ' + address.country;
  if (country !== 'nigeria') return '';
  if (!coverage.states?.some(s => canonicalState(country,s) === state)) return 'unavailable in ' + (address.state || 'your state');
  return '';
}

export function requireCataloguePage<T extends {items:unknown[]; nextOffset:number|null; deliveryFilterApplied?:boolean}>(response:T,destination:DeliveryDestination|null):T {
  if (!Array.isArray(response?.items)) throw new Error('The price catalogue requires the updated Gleenc backend.');
  return requireDeliveryFilter(response,destination);
}
