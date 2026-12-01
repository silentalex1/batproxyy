const DEVICE_KEY = 'batprox-device';

export interface RememberedDevice {
  token: string;
  user: string;
}

export function rememberDevice(token: string, user: string) {
  try { localStorage.setItem(DEVICE_KEY, JSON.stringify({ token, user })); } catch {}
}

export function forgetDevice() {
  try { localStorage.removeItem(DEVICE_KEY); } catch {}
}

export function getRememberedDevice(): RememberedDevice | null {
  try {
    const raw = JSON.parse(localStorage.getItem(DEVICE_KEY) || 'null');
    if (raw && typeof raw.token === 'string' && raw.token && typeof raw.user === 'string' && raw.user) return { token: raw.token, user: raw.user };
  } catch {}
  return null;
}
