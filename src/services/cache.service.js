import redis from '../config/redis.js';

const CACHE_PREFIX = 'equipment:';
const CACHE_TTL = 300; // 5 minutes

function buildCacheKey(params = {}) {
  const parts = Object.entries(params)
    .filter(([_, v]) => v !== undefined && v !== null && v !== '')
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`);
  return `${CACHE_PREFIX}${parts.length ? parts.join('&') : 'all'}`;
}

async function getCachedEquipment(params) {
  const key = buildCacheKey(params);
  const cached = await redis.get(key);
  return cached ? JSON.parse(cached) : null;
}

async function cacheEquipment(params, data) {
  const key = buildCacheKey(params);
  await redis.set(key, JSON.stringify(data), 'EX', CACHE_TTL);
}

async function invalidateEquipmentCache() {
  const keys = await redis.keys(`${CACHE_PREFIX}*`);
  if (keys.length > 0) await redis.del(keys);
}

export default { getCachedEquipment, cacheEquipment, invalidateEquipmentCache };
