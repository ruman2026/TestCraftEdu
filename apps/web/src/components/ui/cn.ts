/** Join class names, dropping falsy parts. Components avoid conflicting utilities by design (no tailwind-merge). */
export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}
