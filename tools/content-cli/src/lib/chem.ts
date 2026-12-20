/** Element counts for a simple formula (`Fe2(SO4)3`); null when it uses anything we do not model (charges, hydrates, states we cannot strip). */
export function countElements(formula: string): Map<string, number> | null {
  const stack: Array<Map<string, number>> = [new Map()];
  let i = 0;
  const num = (): number => {
    let j = i;
    while (j < formula.length && /\d/.test(formula[j]!)) j++;
    const n = j > i ? Number(formula.slice(i, j)) : 1;
    i = j;
    return n;
  };
  while (i < formula.length) {
    const c = formula[i]!;
    if (c === '(' || c === '[') {
      stack.push(new Map());
      i++;
    } else if (c === ')' || c === ']') {
      if (stack.length < 2) return null;
      i++;
      const group = stack.pop()!;
      const mult = num();
      const top = stack[stack.length - 1]!;
      for (const [el, n] of group) top.set(el, (top.get(el) ?? 0) + n * mult);
    } else if (/[A-Z]/.test(c)) {
      let el = c;
      i++;
      if (i < formula.length && /[a-z]/.test(formula[i]!)) el += formula[i++];
      const n = num();
      const top = stack[stack.length - 1]!;
      top.set(el, (top.get(el) ?? 0) + n);
    } else return null;
  }
  return stack.length === 1 ? stack[0]! : null;
}

const ARROW = /\s*(?:<=>>?|<<=>|<->|->|<-|=>|=)\s*/;
const STATE = /\((?:s|l|g|aq)\)/g;

function side(text: string): Map<string, number> | null {
  const total = new Map<string, number>();
  for (const raw of text.split(/\s+\+\s+/)) {
    const m = /^(\d+(?:\/\d+)?)?\s*(.+)$/.exec(raw.trim());
    if (!m) return null;
    const coef = m[1]
      ? m[1].includes('/')
        ? Number(m[1].split('/')[0]) / Number(m[1].split('/')[1])
        : Number(m[1])
      : 1;
    const counts = countElements(m[2]!.replace(STATE, ''));
    if (!counts) return null;
    for (const [el, n] of counts) total.set(el, (total.get(el) ?? 0) + n * coef);
  }
  return total;
}

/** `false` only when we could parse both sides and the element counts differ; unparseable → `null` (never flagged). */
export function isBalanced(equation: string): boolean | null {
  const parts = equation.split(ARROW);
  if (parts.length !== 2) return null;
  const [l, r] = [side(parts[0]!), side(parts[1]!)];
  if (!l || !r) return null;
  const els = new Set([...l.keys(), ...r.keys()]);
  for (const el of els) if (Math.abs((l.get(el) ?? 0) - (r.get(el) ?? 0)) > 1e-9) return false;
  return true;
}

/** Contents of every `\ce{...}` (one nesting level of braces). */
export function ceExpressions(text: string): string[] {
  return [...text.matchAll(/\\ce\{((?:[^{}]|\{[^{}]*\})*)\}/g)].map((m) => m[1]!);
}
