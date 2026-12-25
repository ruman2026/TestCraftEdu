import { TokenBucketLimiter } from './rate-limit';

/**
 * PRD L.4: "Practice check / reveal" is one endpoint group, 400 per hour per signed-in user. One bucket shared by
 * POST /api/questions/[publicCode]/reveal and POST /api/practice/check, so the two routes together allow 400, not 800.
 * Guests are bounded by the K.3 daily counters instead (lib/reveal/guest-limits.ts).
 */
export const answerLimiter = new TokenBucketLimiter(400, 60 * 60 * 1000, 5_000);
