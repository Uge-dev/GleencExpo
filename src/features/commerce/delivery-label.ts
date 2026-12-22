import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { create } from './vendor/qr-core';

const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!));

export async function shareDeliveryLabel(input: {
  code: string;
  orderId: string;
  productName: string;
  buyerName: string;
  quantity: number;
  productId?: string;
  products?: {id:string;name:string;quantity:number}[];
}) {
  const matrix = create([{ data: input.code, mode: 'alphanumeric' }], { errorCorrectionLevel: 'M' }).modules;
  const cells: string[] = [];
  for (let row = 0; row < matrix.size; row++) {
    for (let column = 0; column < matrix.size; column++) {
      if (matrix.data[row * matrix.size + column]) cells.push(`<rect x="${column + 4}" y="${row + 4}" width="1" height="1"/>`);
    }
  }
  const side = matrix.size + 8;
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width"><style>body{font-family:-apple-system,Arial,sans-serif;color:#142033;padding:24px}.label{border:2px solid #142033;border-radius:18px;padding:24px;max-width:430px;margin:auto;text-align:center}.brand{color:#e43830;font-weight:900;letter-spacing:3px}.name{font-size:22px;font-weight:800;margin:18px 0 8px}.meta{color:#566477;font-size:14px;line-height:1.6}.qr{margin:22px auto;background:white}.code{font-family:monospace;font-size:13px;letter-spacing:2px;word-break:break-all}.note{font-size:12px;color:#566477;margin-top:18px}</style></head><body><div class="label"><div class="brand">GLEENC</div><div class="name">${escapeHtml(input.productName)}</div><div class="meta">Order ${escapeHtml(input.orderId)}<br>Buyer: ${escapeHtml(input.buyerName)}<br>Total units: ${input.quantity}${input.productId?'<br>Product ID: '+escapeHtml(input.productId):''}${input.products?.length ? '<br>Included products:<br>'+input.products.map(p=>escapeHtml(p.name)+' × '+p.quantity+' ('+escapeHtml(p.id)+')').join('<br>'): ''}</div><svg class="qr" xmlns="http://www.w3.org/2000/svg" width="280" height="280" viewBox="0 0 ${side} ${side}" shape-rendering="crispEdges"><rect width="${side}" height="${side}" fill="white"/><g fill="black">${cells.join('')}</g></svg><div class="code">${escapeHtml(input.code)}</div><div class="note">Attach this label to the complete seller shipment. Only the purchasing buyer can verify receipt inside their own Gleenc account.</div></div></body></html>`;
  const file = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf' });
  return file.uri;
}
