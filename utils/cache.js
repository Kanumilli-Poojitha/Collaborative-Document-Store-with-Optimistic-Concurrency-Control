const Redis = require("ioredis");

const DEFAULT_TTL_SECONDS = Number(process.env.CACHE_TTL_SECONDS || 60);
const cacheMode = (process.env.CACHE_MODE || "memory").toLowerCase();

const memoryCache = new Map();
let redisClient = null;

if (cacheMode === "redis" && process.env.REDIS_URL) {
	redisClient = new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: 1, enableReadyCheck: true });
	redisClient.on("error", (error) => {
		console.warn("Redis unavailable, falling back to memory cache:", error.message);
	});
}

function cleanupMemoryCache() {
	const now = Date.now();
	for (const [key, value] of memoryCache.entries()) {
		if (value.expiresAt <= now) {
			memoryCache.delete(key);
		}
	}
}

async function getCache(key) {
	if (redisClient && redisClient.status === "ready") {
		const raw = await redisClient.get(key);
		return raw ? JSON.parse(raw) : null;
	}

	cleanupMemoryCache();
	const record = memoryCache.get(key);
	if (!record) {
		return null;
	}
	return record.value;
}

async function setCache(key, value, ttlSeconds = DEFAULT_TTL_SECONDS) {
	if (redisClient && redisClient.status === "ready") {
		await redisClient.set(key, JSON.stringify(value), "EX", ttlSeconds);
		return;
	}

	memoryCache.set(key, {
		value,
		expiresAt: Date.now() + ttlSeconds * 1000,
	});
}

async function delCacheByPattern(pattern) {
	if (redisClient && redisClient.status === "ready") {
		const keys = await redisClient.keys(pattern);
		if (keys.length > 0) {
			await redisClient.del(keys);
		}
		return;
	}

	for (const key of memoryCache.keys()) {
		if (matchesPattern(key, pattern)) {
			memoryCache.delete(key);
		}
	}
}

function matchesPattern(key, pattern) {
	if (!pattern.includes("*")) {
		return key === pattern;
	}

	const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
	const regex = new RegExp("^" + escaped + "$");
	return regex.test(key);
}

function buildDocumentsListCacheKey(query) {
	const entries = Object.entries(query || {}).sort(([a], [b]) => a.localeCompare(b));
	const serialized = entries
		.map(([key, value]) => key + "=" + String(value))
		.join("&");
	return "documents:list:" + serialized;
}

function buildDocumentSlugCacheKey(slug) {
	return "documents:slug:" + slug;
}

async function invalidateDocumentCaches(slug) {
	await delCacheByPattern("documents:list:*");
	if (slug) {
		await delCacheByPattern(buildDocumentSlugCacheKey(slug));
	}
}

module.exports = {
	getCache,
	setCache,
	invalidateDocumentCaches,
	buildDocumentsListCacheKey,
	buildDocumentSlugCacheKey,
};
