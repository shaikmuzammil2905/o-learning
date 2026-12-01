import { Preferences } from '@capacitor/preferences';

const TOKEN_KEY = 'olearn_token';
let cachedToken: string | null = typeof window !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null;

// Prime the cache from Preferences on startup
if (typeof window !== 'undefined') {
  Preferences.get({ key: TOKEN_KEY })
    .then(({ value }) => {
      if (value) {
        cachedToken = value;
        localStorage.setItem(TOKEN_KEY, value);
      }
    })
    .catch(() => {});
}

export const storage = {
  async getToken(): Promise<string | null> {
    try {
      const { value } = await Preferences.get({ key: TOKEN_KEY });
      if (value) {
        cachedToken = value;
        return value;
      }
    } catch {
      // Fallback
    }
    return cachedToken || (typeof window !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null);
  },

  getTokenSync(): string | null {
    if (cachedToken) return cachedToken;
    if (typeof window !== 'undefined') {
      return localStorage.getItem(TOKEN_KEY);
    }
    return null;
  },

  async setToken(token: string): Promise<void> {
    cachedToken = token;
    if (typeof window !== 'undefined') {
      localStorage.setItem(TOKEN_KEY, token);
    }
    try {
      await Preferences.set({ key: TOKEN_KEY, value: token });
    } catch {
      // Ignore
    }
  },

  async removeToken(): Promise<void> {
    cachedToken = null;
    if (typeof window !== 'undefined') {
      localStorage.removeItem(TOKEN_KEY);
    }
    try {
      await Preferences.remove({ key: TOKEN_KEY });
    } catch {
      // Ignore
    }
  },
};
