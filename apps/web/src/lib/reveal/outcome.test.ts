import { describe, expect, it } from 'vitest';
import { parseRevealParam, revealOutcome } from './outcome';

// PRD K.3, K.4, K.7; DESIGN_SYSTEM §4.4.1: every reveal response maps to exactly one UI state.
const page = { publicCode: 'Q7K2M9P', versionNo: 2, type: 'MCQ' as const };
const mcq = {
  type: 'MCQ',
  publicCode: 'Q7K2M9P',
  versionNo: 2,
  correctPosition: 3,
  explanation: { tier: 1, conceptHtml: '<p>c</p>', reasoningHtml: null, misconceptionHtml: null },
  optionNotes: [{ position: 1, noteHtml: '<p>n</p>' }],
  aiAssisted: true,
};

describe('revealOutcome', () => {
  it('200 with a valid body for this question and version: revealed', () => {
    const v = revealOutcome(200, mcq, page);
    expect(v.kind).toBe('revealed');
    if (v.kind === 'revealed' && v.data.type === 'MCQ') expect(v.data.correctPosition).toBe(3);
  });

  it('200 for a newer version than the cached page: changed, never a possibly wrong highlight', () => {
    expect(revealOutcome(200, { ...mcq, versionNo: 3 }, page)).toEqual({ kind: 'changed' });
  });

  it('200 with a malformed body, another question or another type: error', () => {
    expect(revealOutcome(200, { ...mcq, extra: 1 }, page)).toEqual({ kind: 'error' });
    expect(revealOutcome(200, { ...mcq, publicCode: 'QAAAAAA' }, page)).toEqual({ kind: 'error' });
    expect(revealOutcome(200, mcq, { ...page, type: 'CQ' })).toEqual({ kind: 'error' });
    expect(revealOutcome(200, null, page)).toEqual({ kind: 'error' });
  });

  it('200 CQ answers', () => {
    const cq = {
      type: 'CQ',
      publicCode: 'Q7K2M9P',
      versionNo: 2,
      answers: [{ label: 'KA', position: 1, answerHtml: '<p>a</p>' }],
      aiAssisted: false,
    };
    expect(revealOutcome(200, cq, { ...page, type: 'CQ' }).kind).toBe('revealed');
  });

  it('401 LOGIN_REQUIRED: the OV-10 login sheet', () => {
    expect(revealOutcome(401, { code: 'LOGIN_REQUIRED' }, page)).toEqual({
      kind: 'login-required',
    });
  });

  it('409 IN_EXAM: the inline lock notice', () => {
    expect(revealOutcome(409, { code: 'IN_EXAM' }, page)).toEqual({ kind: 'in-exam' });
    expect(revealOutcome(409, { code: 'OTHER' }, page)).toEqual({ kind: 'error' });
  });

  it('429 is the OV-09 sheet only for the guest daily limit; the signed-in rate limit is inline', () => {
    expect(revealOutcome(429, { code: 'GUEST_LIMIT_REACHED' }, page)).toEqual({
      kind: 'guest-limit',
    });
    expect(revealOutcome(429, { code: 'RATE_LIMITED' }, page)).toEqual({ kind: 'rate-limited' });
    expect(revealOutcome(429, null, page)).toEqual({ kind: 'rate-limited' });
  });

  it('403, 404, 400 and 5xx: inline error with retry', () => {
    for (const s of [400, 403, 404, 500, 503])
      expect(revealOutcome(s, { code: 'X' }, page), String(s)).toEqual({ kind: 'error' });
  });
});

describe('parseRevealParam (return from sign-in)', () => {
  it('accepts mcq and the four CQ parts only', () => {
    expect(parseRevealParam('mcq')).toEqual({ cq: null });
    expect(parseRevealParam('GA')).toEqual({ cq: 'GA' });
    expect(parseRevealParam('x')).toBeNull();
    expect(parseRevealParam(null)).toBeNull();
  });
});
