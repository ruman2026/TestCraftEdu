// Obvious scraper and headless clients (P2-S10a, PRD L.4/L.5). A stateless check, run by `proxy.ts` on the public and
// student `/api/*` routes only: browsers always send a real User-Agent, scripts usually do not (or announce their library).
// It is a speed bump, not a wall: a determined scraper sets a browser User-Agent, which is what the account-first
// rate limits, the distinct-question cap and the walk detector are for. Cloudflare's bot rules sit in front of it (L.5).
//
// Not guarded (see the matcher in proxy.ts): `/api/auth/*` (Better Auth, own limits, and the CI flows call it from Node),
// `/api/admin/*` (staff, authorized, large uploads), `/api/internal/*` (the worker's revalidate call) and `/api/health*`
// (Docker and monitoring probes).

const SCRAPER_UA: readonly RegExp[] = [
  /headlesschrome/i,
  /phantomjs/i,
  /puppeteer/i,
  /playwright/i,
  /selenium/i,
  /webdriver/i,
  /python-requests/i,
  /python-urllib/i,
  /python-httpx/i,
  /\bhttpx\//i,
  /aiohttp/i,
  /scrapy/i,
  /\bcurl\//i,
  /\bwget\//i,
  /libwww-perl/i,
  /go-http-client/i,
  /^java\//i,
  /apache-httpclient/i,
  /okhttp/i,
  /node-fetch/i,
  /\baxios\//i,
  /^undici/i,
  /^node$/i,
  /httrack/i,
  /mechanize/i,
  /zgrab/i,
];

/** No browser sends an empty or tiny User-Agent. */
const MIN_UA_LENGTH = 8;

export function isScraperUserAgent(ua: string | null | undefined): boolean {
  if (!ua || ua.trim().length < MIN_UA_LENGTH) return true;
  return SCRAPER_UA.some((r) => r.test(ua));
}
