export type Browser =
  'Chrome' | 'Firefox' | 'Safari' | 'Edge' | 'Opera' | 'Samsung Internet' | 'Other';
export type Os = 'Android' | 'iOS' | 'Windows' | 'macOS' | 'Linux' | 'Other';

/**
 * Browser family and OS for the Devices page (AUTH-06). Deliberately tiny and dependency-free:
 * order matters because most engines also claim "Chrome" or "Safari" in their UA string.
 */
export function parseUserAgent(ua: string | null | undefined): { browser: Browser; os: Os } {
  const s = ua ?? '';
  const browser: Browser = /Edg(e|A|iOS)?\//.test(s)
    ? 'Edge'
    : /OPR\/|Opera/.test(s)
      ? 'Opera'
      : /SamsungBrowser\//.test(s)
        ? 'Samsung Internet'
        : /Firefox\/|FxiOS\//.test(s)
          ? 'Firefox'
          : /Chrome\/|CriOS\//.test(s)
            ? 'Chrome'
            : /Safari\//.test(s)
              ? 'Safari'
              : 'Other';
  const os: Os = /Android/.test(s)
    ? 'Android'
    : /iPhone|iPad|iPod/.test(s)
      ? 'iOS'
      : /Windows/.test(s)
        ? 'Windows'
        : /Mac OS X|Macintosh/.test(s)
          ? 'macOS'
          : /Linux|X11/.test(s)
            ? 'Linux'
            : 'Other';
  return { browser, os };
}
