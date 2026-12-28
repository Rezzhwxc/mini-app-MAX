/**
 * Тема оформления приложения.
 *
 * THEME задаёт текущую тему:
 *   "none"   — обычная тема, без сезонных украшений;
 *   "winter" — зимние украшения (гирлянда на странице меню).
 *
 * Значение вешается на <html> как data-theme, по нему CSS включает нужные
 * украшения. Достаточно поменять значение ниже.
 */
export type Theme = 'none' | 'winter';

export const THEME: Theme = 'winter';

/** Вешает тему на <html> (data-theme); по нему CSS включает сезонные украшения. */
export function applyTheme(): void {
  document.documentElement.dataset.theme = THEME;
}
