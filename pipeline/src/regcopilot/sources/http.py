"""A polite HTTP client: identifies itself, rate-limits per host, retries with backoff, caches to disk.

Regulators' websites are public infrastructure. The ingestion job fetches each page at most once
(the cache survives between runs in CI), waits between requests, and backs off on errors.
"""

from __future__ import annotations

import hashlib
import logging
import time
from pathlib import Path
from urllib.parse import urlsplit

import httpx

log = logging.getLogger(__name__)

USER_AGENT = (
    "Mozilla/5.0 (compatible; RegCopilotBot/1.0; +https://github.com/amannraj0/RegCopilot) "
    "research crawler for public regulatory circulars"
)


class FetchError(RuntimeError):
    pass


class PoliteClient:
    def __init__(self, cache_dir: Path | None = None, min_interval: float = 1.0, retries: int = 4, timeout: float = 45):
        self.cache_dir = cache_dir
        self.min_interval = min_interval
        self.retries = retries
        self._last: dict[str, float] = {}
        self.stats = {"requests": 0, "cache_hits": 0, "errors": 0}
        self._client = httpx.Client(
            headers={
                "User-Agent": USER_AGENT,
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,application/pdf;q=0.9,*/*;q=0.8",
                "Accept-Language": "en-IN,en;q=0.9",
            },
            timeout=timeout,
            follow_redirects=True,
        )

    def close(self) -> None:
        self._client.close()

    def _cache_path(self, key: str) -> Path | None:
        if not self.cache_dir:
            return None
        h = hashlib.sha256(key.encode()).hexdigest()
        return self.cache_dir / h[:2] / h

    def _wait(self, url: str) -> None:
        host = urlsplit(url).netloc
        gap = time.monotonic() - self._last.get(host, 0)
        if gap < self.min_interval:
            time.sleep(self.min_interval - gap)
        self._last[host] = time.monotonic()

    def get(self, url: str, *, data: dict[str, str] | None = None, use_cache: bool = True) -> bytes:
        key = url + ("?" + "&".join(f"{k}={v}" for k, v in sorted(data.items())) if data else "")
        path = self._cache_path(key)
        if use_cache and path and path.exists():
            self.stats["cache_hits"] += 1
            return path.read_bytes()
        delay = 2.0
        for attempt in range(1, self.retries + 1):
            self._wait(url)
            self.stats["requests"] += 1
            try:
                r = self._client.post(url, data=data) if data is not None else self._client.get(url)
                if r.status_code == 200:
                    if path:
                        path.parent.mkdir(parents=True, exist_ok=True)
                        path.write_bytes(r.content)
                    return r.content
                if r.status_code in (404, 410):
                    raise FetchError(f"{r.status_code} {url}")
                log.warning("HTTP %s for %s (attempt %d)", r.status_code, url, attempt)
            except httpx.HTTPError as e:
                log.warning("%s for %s (attempt %d)", type(e).__name__, url, attempt)
            time.sleep(delay)
            delay *= 2
        self.stats["errors"] += 1
        raise FetchError(f"giving up on {url}")
