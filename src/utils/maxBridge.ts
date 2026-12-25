export type MaxBackButton = {
  isVisible?: boolean;
  show: () => void;
  hide: () => void;
  onClick: (callback: () => void) => void;
  offClick: (callback: () => void) => void;
};

export type MaxWebApp = {
  initData?: string;
  platform?: string;
  version?: string;
  deviceName?: string;
  BackButton?: MaxBackButton;
  enableClosingConfirmation?: () => void;
  disableClosingConfirmation?: () => void;
  getViewportSize?: () => Promise<{ width: string; height: string }>;
  openLink?: (url: string) => void;
  downloadFile?: (url: string, fileName: string) => Promise<{ status: string }>;
};

declare global {
  interface Window {
    WebApp?: MaxWebApp;
  }
}

export function getWebApp(): MaxWebApp | null {
  if (typeof window === 'undefined') return null;
  return window.WebApp ?? null;
}

/**
 * Оригинальная строка initData для отправки на сервер.
 * Не нормализуем её: сервер проверяет подпись байт-в-байт.
 */
export function getInitData(): string {
  const webApp = getWebApp();
  return typeof webApp?.initData === 'string' ? webApp.initData : '';
}

export function hasMaxInitData(): boolean {
  return getInitData().length > 0;
}
