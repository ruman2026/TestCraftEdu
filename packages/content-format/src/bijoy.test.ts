import { describe, expect, it } from 'vitest';
import { detectBijoy } from './bijoy';

// N.4.1 fix #8: true positives on Bijoy samples, never an error for ×, KaTeX, numbers, units or English.
describe('detectBijoy', () => {
  it('flags Bijoy text with signature characters inside words', () => {
    expect(detectBijoy('AvgvK‡K ‡`Lvi Rb¨ Kv‡Q Avmyb')).toBe('DETECTED');
    expect(detectBijoy('cÖ_g Kvh©µg')).toBe('DETECTED');
    expect(detectBijoy('Zvi mv‡_ Ges Av‡iK¨')).toBe('DETECTED');
  });

  it('only warns when the text has Bijoy words but no signature characters', () => {
    expect(detectBijoy('Avwg Ges Zvi')).toBe('SUSPECTED');
    expect(detectBijoy('We can see Av here')).toBe('NONE');
  });

  it('never flags real Bengali, even next to Latin or a stray ©', () => {
    expect(detectBijoy('একটি বস্তুর ভর 2 kg এবং বেগ 3 m/s')).toBe('NONE');
    expect(detectBijoy('বল (F) = ma এবং © NCTB')).toBe('NONE');
    expect(detectBijoy('Av‡Mi cÖkœ — এখানে বাংলা আছে')).toBe('NONE');
  });

  it('never flags ×, pure math, chemistry, numbers, units or English', () => {
    expect(detectBijoy('2 × 3 = 6')).toBe('NONE');
    expect(detectBijoy('$E_k = \\tfrac{1}{2}mv^2$')).toBe('NONE');
    expect(detectBijoy('$$\\int_0^1 x\\,dx$$')).toBe('NONE');
    expect(detectBijoy('\\ce{N2 + 3H2 <=> 2NH3}')).toBe('NONE');
    expect(detectBijoy('12.5 kg')).toBe('NONE');
    expect(detectBijoy('9.8 m/s^2')).toBe('NONE');
    expect(detectBijoy('The kinetic energy of a body is half m v squared.')).toBe('NONE');
    expect(detectBijoy('© 2024')).toBe('NONE');
    expect(detectBijoy('')).toBe('NONE');
  });

  it('math inside Bijoy text does not hide it', () => {
    expect(detectBijoy('‡Kv‡bv eKz $x^2$ Gi gvb')).toBe('DETECTED');
  });
});
