export const API_BASE = '/api';

export const ENDPOINTS = {
  newCaptcha: `${API_BASE}/captcha/new`,
  requestCode: `${API_BASE}/auth/request-code`,
  verifyCode: `${API_BASE}/auth/verify-code`,
  me: `${API_BASE}/auth/me`,
  logout: `${API_BASE}/auth/logout`,
  maxAuth: `${API_BASE}/auth/max`,
  maxRequestCode: `${API_BASE}/auth/max/request-code`,
  maxBind: `${API_BASE}/auth/max/bind`,
  menu: `${API_BASE}/menu`,
  image: `${API_BASE}/image`,
  locations: `${API_BASE}/locations`,
  createOrder: `${API_BASE}/orders`,
  ordersHistory: `${API_BASE}/orders/history`,
} as const;

export type ApiResult<T> = {
  response: Response;
  data: T | null;
};

export async function postJson<T = Record<string, unknown>>(
  url: string,
  payload: unknown
): Promise<{ response: Response; data: T }> {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    credentials: 'same-origin',
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => ({}))) as T;
  return { response, data };
}

export async function getJson<T = unknown>(url: string): Promise<ApiResult<T>> {
  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'same-origin',
  });

  const data = (await response.json().catch(() => null)) as T | null;
  return { response, data };
}
