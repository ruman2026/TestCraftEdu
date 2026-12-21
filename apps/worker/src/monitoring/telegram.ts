export type Notify = (text: string) => Promise<boolean>;

/** The bot token is part of the URL: never log the URL or the thrown error (PRD L.9). */
export function createTelegramNotify(options: {
  apiBase: string;
  token: string;
  chatId: string;
  onFailure: (reason: string) => void;
}): Notify {
  return async (text) => {
    try {
      const res = await fetch(`${options.apiBase}/bot${options.token}/sendMessage`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chat_id: options.chatId, text: `[TestCraftEdu] ${text}` }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) options.onFailure(`HTTP ${res.status}`);
      return res.ok;
    } catch (err) {
      options.onFailure(err instanceof Error ? err.name : 'unknown');
      return false;
    }
  };
}
