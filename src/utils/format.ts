export function normalizeText(value: unknown): string {
  return String(value ?? '')
    .toLowerCase()
    .replaceAll('ё', 'е')
    .trim();
}

export function toFiniteNumber(value: unknown, fallback = 0): number {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

const priceFormatter = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatPrice(value: unknown): string {
  return priceFormatter.format(toFiniteNumber(value, 0));
}

export function sanitizeSingleLine(value: unknown): string {
  let result = '';
  for (const char of String(value ?? '')) {
    const code = char.charCodeAt(0);
    result += code <= 0x1f || code === 0x7f ? ' ' : char;
  }
  return result.trim();
}
