# Self-hosted fonts (DESIGN_SYSTEM §2.5.1, Option C, founder-approved)

| File                             | Source                                                     | Licence     | Bytes  |
| -------------------------------- | ---------------------------------------------------------- | ----------- | ------ |
| `HindSiliguri-400-bengali.woff2` | Google Fonts, Hind Siliguri 400, `bengali` subset (v14)    | SIL OFL 1.1 | 71,076 |
| `Inter-var-latin.woff2`          | Google Fonts, Inter variable 400–700, `latin` subset (v21) | SIL OFL 1.1 | 48,368 |

Together 119,444 B = 116.6 KB, the design-stage estimate. The Hind Siliguri Latin subset is **not**
shipped: Latin glyphs fall through to Inter. Loaded with `next/font/local` (no runtime request to Google).
The real transfer size is measured in the built output (`pnpm --filter @hsc/web build`), not assumed.
