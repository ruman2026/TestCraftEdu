import { z } from 'zod';
import { LIMITED_FEATURES } from './limit';

// PUB-14 data: public, cached (K.7). Plan names, prices, terms and the four limits the platform enforces. Nothing
// personal, nothing about questions or answers.
export const planFeatureSchema = z
  .object({
    featureKey: z.enum(LIMITED_FEATURES),
    enabled: z.boolean(),
    /** null = unlimited (or, for MODEL_TEST_ACCESS, a yes/no feature). */
    limit: z.number().int().min(0).nullable(),
  })
  .strict();

export type PlanFeatureDTO = z.infer<typeof planFeatureSchema>;

export const planCardSchema = z
  .object({
    code: z.string(),
    nameBn: z.string(),
    nameEn: z.string(),
    priceBdt: z.number().int().min(0),
    durationDays: z.number().int().positive().nullable(),
    fixedEndAt: z.iso.datetime().nullable(),
    isFree: z.boolean(),
    features: z.array(planFeatureSchema).length(LIMITED_FEATURES.length),
  })
  .strict();
export type PlanCardDTO = z.infer<typeof planCardSchema>;

export const pricingSchema = z.object({ plans: z.array(planCardSchema).max(12) }).strict();
export type PricingDTO = z.infer<typeof pricingSchema>;
