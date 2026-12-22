function advanceMonths(date: Date, count: number): Date {
  const firstOfMonth = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + count, 1));
  const lastDay = new Date(Date.UTC(firstOfMonth.getUTCFullYear(), firstOfMonth.getUTCMonth() + 1, 0)).getUTCDate();
  firstOfMonth.setUTCDate(Math.min(date.getUTCDate(), lastDay));
  firstOfMonth.setUTCHours(date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds(), date.getUTCMilliseconds());
  return firstOfMonth;
}

export function postedAgo(value: number | string, now = Date.now()): string {
  const raw = typeof value === 'string' ? Date.parse(value) : value;
  const timestamp = typeof value === 'number' && value < 1e12 ? value * 1000 : raw;
  if (!Number.isFinite(timestamp) || timestamp <= 0) return '';
  const elapsed = Math.max(0, now - timestamp);
  const minutes = Math.floor(elapsed / 60_000);
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(elapsed / 3_600_000);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(elapsed / 86_400_000);
  if (days < 7) return `${days}d`;
  const start = new Date(timestamp);
  const end = new Date(now);
  let months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth();
  if (months > 0 && advanceMonths(start, months).getTime() > now) months -= 1;
  if (months < 1) return `${Math.floor(days / 7)}w`;
  if (months < 12) return `${months}mo`;
  const years = Math.floor(months / 12);
  return `${years}yr`;
}
