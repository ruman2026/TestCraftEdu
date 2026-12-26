import { generatePublicCode } from '@hsc/db';
import { describe, expect, it } from 'vitest';
import { isScraperUserAgent } from './ua-guard';
import {
  DistinctQuestionTracker,
  THROTTLE_COST,
  WALK_MAX_STEP,
  WALK_RUN,
  WalkDetector,
  clearThrottle,
  codeValue,
  isThrottled,
  markThrottled,
  throttleCostFor,
} from './scraper';

const CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const PHONE =
  'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
const SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

describe('isScraperUserAgent (P2-S10a API guard)', () => {
  it('lets real browsers through', () => {
    for (const ua of [
      CHROME,
      PHONE,
      SAFARI,
      'Mozilla/5.0 (X11; Linux x86_64; rv:127.0) Gecko/20100101 Firefox/127.0',
    ])
      expect(isScraperUserAgent(ua), ua).toBe(false);
  });

  it('refuses a missing, empty or tiny User-Agent', () => {
    for (const ua of [null, undefined, '', '   ', 'x', 'bot', 'Mozilla'])
      expect(isScraperUserAgent(ua), String(ua)).toBe(true);
  });

  it('refuses headless browsers, automation drivers and HTTP libraries', () => {
    for (const ua of [
      `${CHROME} HeadlessChrome/126.0.0.0`.replace(
        'Chrome/126.0.0.0 Safari/537.36',
        'HeadlessChrome/126.0.0.0 Safari/537.36',
      ),
      'Mozilla/5.0 (Unknown; Linux x86_64) AppleWebKit/538.1 (KHTML, like Gecko) PhantomJS/2.1.1 Safari/538.1',
      'Mozilla/5.0 Puppeteer',
      'Playwright/1.45.0',
      'Mozilla/5.0 selenium-webdriver',
      'python-requests/2.31.0',
      'python-httpx/0.27.0',
      'Python-urllib/3.12',
      'aiohttp/3.9.5',
      'Scrapy/2.11.0 (+https://scrapy.org)',
      'curl/8.4.0',
      'Wget/1.21.4',
      'Go-http-client/2.0',
      'Java/17.0.2',
      'Apache-HttpClient/4.5.14',
      'okhttp/4.12.0',
      'node-fetch/1.0 (+https://github.com/bitinn/node-fetch)',
      'axios/1.7.2',
      'undici',
      'node',
    ])
      expect(isScraperUserAgent(ua), ua).toBe(true);
  });
});

describe('codeValue', () => {
  it('maps a public code to its position in the code space, null for anything else', () => {
    expect(codeValue('Q000000')).toBe(0);
    expect(codeValue('Q000001')).toBe(1);
    expect(codeValue('Q00000Z')).toBe(31);
    expect(codeValue('Q000010')).toBe(32);
    expect(codeValue('Q7K2M9P')).not.toBeNull();
    for (const bad of [
      '',
      'Q12345',
      'Q1234567',
      'q000000',
      'Q00000I',
      'Q00000O',
      'Q00000U',
      'Q00000L',
      'X000000',
    ])
      expect(codeValue(bad), bad).toBeNull();
  });
});

describe('WalkDetector (sequential publicCode walk)', () => {
  const code = (n: number) => {
    const A = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
    let s = '';
    for (let i = 0; i < 6; i++) {
      s = A[n % 32] + s;
      n = Math.floor(n / 32);
    }
    return `Q${s}`;
  };

  it('flags a run of nearby codes after WALK_RUN steps, then starts over', () => {
    const w = new WalkDetector();
    let flagged = -1;
    for (let i = 0; i <= WALK_RUN + 2; i++)
      if (w.observe('u', code(1000 + i * 5))) {
        flagged = i;
        break;
      }
    expect(flagged).toBe(WALK_RUN); // the first call only sets the start; the 8th step trips it
    // the run restarted: the next seven nearby steps are not flagged again
    for (let i = 0; i < WALK_RUN - 1; i++) expect(w.observe('u', code(2000 + i * 3))).toBe(false);
  });

  it('browsing is never a walk: far-apart (random) codes, repeats, and malformed codes do not count', () => {
    const w = new WalkDetector();
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff);
    for (let i = 0; i < 500; i++) expect(w.observe('u', code(rnd() % 30_000_000))).toBe(false);
    for (let i = 0; i < 20; i++) expect(w.observe('same', code(5))).toBe(false);
    for (let i = 0; i < 20; i++) expect(w.observe('bad', 'nope')).toBe(false);
  });

  it('a student working down a chapter is not a walk: real generated codes, in displayed order, at any pace', () => {
    // The detector's premise is that Question.publicCode is random (generatePublicCode, crypto.randomInt), so the order
    // a chapter is listed in (id order) says nothing about code order. This pins that premise with the real generator:
    // if codes ever became sequential or time-ordered, this test fails before real students get throttled.
    const w = new WalkDetector();
    for (let i = 0; i < 2_000; i++) expect(w.observe('student', generatePublicCode())).toBe(false);
  });

  it('a fast scripted walk through neighbouring codes is flagged', () => {
    const w = new WalkDetector();
    const start = 123_456_789;
    const hits = Array.from({ length: 30 }, (_, i) => w.observe('bot', code(start + i * 2))).filter(
      Boolean,
    );
    expect(hits.length).toBeGreaterThanOrEqual(3);
  });

  it('a step wider than WALK_MAX_STEP breaks the run', () => {
    const w = new WalkDetector();
    for (let i = 0; i < WALK_RUN - 1; i++) w.observe('u', code(100 + i));
    expect(w.observe('u', code(100 + WALK_RUN + WALK_MAX_STEP + 10))).toBe(false); // too far: run reset
    for (let i = 0; i < WALK_RUN - 1; i++) expect(w.observe('u', code(9000 + i))).toBe(false);
  });

  it('accounts are independent, and the state is bounded (an LRU of accounts)', () => {
    const w = new WalkDetector(2);
    for (let i = 0; i < WALK_RUN - 1; i++) w.observe('a', code(10 + i));
    w.observe('b', code(1));
    w.observe('c', code(2)); // evicts the least recently used account (a)
    expect(w.observe('a', code(10 + WALK_RUN))).toBe(false); // a's run was forgotten
  });
});

describe('DistinctQuestionTracker (daily distinct-question cap)', () => {
  it('counts distinct codes per account per day and stops growing one past the cap', () => {
    const t = new DistinctQuestionTracker();
    expect(t.add('u', 'd1', ['Qa', 'Qb', 'Qa'], 5)).toBe(2);
    expect(t.add('u', 'd1', ['Qc', 'Qd', 'Qe', 'Qf', 'Qg', 'Qh', 'Qi'], 5)).toBe(6); // cap + 1: enough to flag
    expect(t.add('u', 'd1', ['Qj', 'Qk'], 5)).toBe(6);
  });

  it('starts over on a new day and keeps accounts apart', () => {
    const t = new DistinctQuestionTracker();
    t.add('u', 'd1', ['Qa', 'Qb'], 100);
    expect(t.add('v', 'd1', ['Qa'], 100)).toBe(1);
    expect(t.add('u', 'd2', ['Qa'], 100)).toBe(1);
  });

  it('is bounded: an LRU of accounts', () => {
    const t = new DistinctQuestionTracker(2);
    t.add('a', 'd', ['Q1', 'Q2'], 100);
    t.add('b', 'd', ['Q1'], 100);
    t.add('c', 'd', ['Q1'], 100); // evicts a
    expect(t.add('a', 'd', ['Q3'], 100)).toBe(1);
  });
});

describe('throttle (10% of the rate)', () => {
  it('a flagged account pays ten tokens a request until cleared', () => {
    const id = 'throttle-test-user';
    expect(throttleCostFor(id)).toBe(1);
    markThrottled(id);
    expect(isThrottled(id)).toBe(true);
    expect(throttleCostFor(id)).toBe(THROTTLE_COST);
    expect(THROTTLE_COST).toBe(10);
    clearThrottle(id);
    expect(throttleCostFor(id)).toBe(1);
  });
});
