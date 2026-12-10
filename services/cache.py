"""Redis-backed caching with an in-process TTL fallback.

Redis is the primary cache. If the Redis server is not reachable (for example a
fresh machine during a quick demo), the app transparently degrades to a thread
safe in-memory cache so no user-facing request ever fails because of caching.
"""

import json
import logging
import threading
import time

import redis
from redis.exceptions import RedisError

logger = logging.getLogger(__name__)

PREFIX = "tma:"


class _MemoryCache:
    """Minimal TTL cache used only when Redis is unavailable."""

    def __init__(self):
        self._data = {}
        self._lock = threading.Lock()

    def get(self, key):
        with self._lock:
            entry = self._data.get(key)
            if not entry:
                return None
            expires_at, value = entry
            if expires_at and expires_at < time.time():
                self._data.pop(key, None)
                return None
            return value

    def set(self, key, value, ttl):
        with self._lock:
            self._data[key] = (time.time() + ttl if ttl else None, value)

    def delete(self, *keys):
        with self._lock:
            for key in keys:
                self._data.pop(key, None)

    def invalidate(self, prefix):
        with self._lock:
            for key in [k for k in self._data if k.startswith(prefix)]:
                self._data.pop(key, None)

    def clear(self):
        with self._lock:
            self._data.clear()

    def count(self):
        return len(self._data)


class CacheService:
    def __init__(self):
        self._client = None
        self._app = None
        self._memory = _MemoryCache()
        self._local_hits = 0
        self._local_misses = 0

    # -- lifecycle ---------------------------------------------------------
    def init_app(self, app):
        self._app = app
        self.connect(app.config.get("REDIS_URL"))

    def connect(self, url):
        try:
            client = redis.Redis.from_url(
                url, decode_responses=True, socket_connect_timeout=0.6, socket_timeout=1.5
            )
            client.ping()
            self._client = client
            logger.info("Redis cache connected: %s", url)
        except (RedisError, OSError, ValueError) as exc:
            self._client = None
            logger.warning("Redis unavailable (%s); using in-memory cache fallback.", exc)
        return self._client is not None

    @property
    def backend(self):
        return "redis" if self._client is not None else "memory"

    @property
    def connected(self):
        return self._client is not None

    # -- basic operations --------------------------------------------------
    def get(self, key):
        full = PREFIX + key
        if self._client is not None:
            try:
                raw = self._client.get(full)
                if raw is None:
                    self._count(False)
                    return None
                self._count(True)
                return json.loads(raw)
            except (RedisError, OSError) as exc:
                logger.warning("Redis GET failed (%s); falling back to memory.", exc)
                self._client = None
        value = self._memory.get(full)
        self._count(value is not None)
        return value

    def set(self, key, value, ttl=60):
        full = PREFIX + key
        try:
            encoded = json.dumps(value, default=str)
        except TypeError:
            encoded = json.dumps(value, default=str)
        if self._client is not None:
            try:
                self._client.setex(full, max(1, int(ttl)), encoded)
                return True
            except (RedisError, OSError) as exc:
                logger.warning("Redis SET failed (%s); falling back to memory.", exc)
                self._client = None
        self._memory.set(full, value, ttl)
        return True

    def delete(self, *keys):
        full = [PREFIX + k for k in keys]
        if self._client is not None:
            try:
                if full:
                    self._client.delete(*full)
            except (RedisError, OSError):
                self._client = None
        self._memory.delete(*full)

    def invalidate(self, *prefixes):
        for prefix in prefixes:
            full = PREFIX + prefix
            if self._client is not None:
                try:
                    for key in self._client.scan_iter(match=full + "*", count=500):
                        self._client.delete(key)
                except (RedisError, OSError):
                    self._client = None
            self._memory.invalidate(full)

    def get_or_set(self, key, ttl, producer):
        cached = self.get(key)
        if cached is not None:
            return cached, True
        value = producer()
        self.set(key, value, ttl)
        return value, False

    # -- observability -----------------------------------------------------
    def _count(self, hit):
        if hit:
            self._local_hits += 1
        else:
            self._local_misses += 1

    def stats(self):
        hits, misses = self._local_hits, self._local_misses
        keys = self._memory.count()
        if self._client is not None:
            try:
                info = self._client.info("stats")
                hits += int(info.get("keyspace_hits", 0))
                misses += int(info.get("keyspace_misses", 0))
                keys = int(self._client.dbsize())
            except (RedisError, OSError):
                pass
        total = hits + misses
        return {
            "backend": self.backend,
            "connected": self.connected,
            "keys": keys,
            "hits": hits,
            "misses": misses,
            "hit_rate": round((hits / total) * 100, 1) if total else 0.0,
        }


cache = CacheService()
