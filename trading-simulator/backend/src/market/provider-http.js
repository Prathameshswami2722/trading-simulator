const entries = new Map();
const quotas = new Map();
const samples = new Map();
export class ProviderError extends Error {
  constructor(provider, status) {
    super(provider + (status === 429 ? ' quota exhausted' : ' data unavailable'));
    this.status = status;
  }
}

export function providerUsage(provider) {
  return samples.get(provider) ?? { requests: 0, cacheHits: 0, failures: 0 };
}

export async function providerRead(provider, url, { headers, text = false, ttl = 60000, perMinute = 25, perDay = Infinity } = {}) {
  const key = provider + ':' + url.pathname + '?' + url.searchParams;
  const now = Date.now();
  const sample = providerUsage(provider);
  samples.set(provider, sample);
  const existing = entries.get(key);
  if (existing?.expires > now) {
    sample.cacheHits++;
    return existing.promise;
  }
  const quota = quotas.get(provider) ?? { start: now, count: 0, day: Math.floor(now / 86400000), daily: 0, blockedUntil: 0 };
  if (now - quota.start >= 60000) {
    quota.start = now;
    quota.count = 0;
  }
  const today = Math.floor(now / 86400000);
  if (today !== quota.day) {
    quota.day = today;
    quota.daily = 0;
  }
  quotas.set(provider, quota);
  if (quota.blockedUntil > now || quota.count >= perMinute || quota.daily >= perDay) throw new ProviderError(provider, 429);
  quota.count++;
  quota.daily++;
  sample.requests++;
  const entry = { expires: Infinity };
  entry.promise = (async () => {
    try {
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(6500), redirect: 'error' });
      if (response.status === 429 || response.status === 418) {
        const delay = Number(response.headers.get('retry-after'));
        quota.blockedUntil = Date.now() + 1000 * (delay > 0 ? delay : 60);
        throw new ProviderError(provider, 429);
      }
      if (!response.ok) throw new ProviderError(provider, 503);
      const data = await (text ? response.text() : response.json());
      entry.expires = Date.now() + ttl;
      return data;
    } catch (error) {
      sample.failures++;
      entries.delete(key);
      throw error instanceof ProviderError ? error : new ProviderError(provider, 503);
    }
  })();
  if (entries.size >= 350) entries.delete(entries.keys().next().value);
  entries.set(key, entry);
  return entry.promise;
}
