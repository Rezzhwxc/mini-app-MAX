import { useSyncExternalStore } from 'react';
import type { CartItem, Product } from '../api/types';

const CART_KEY = 'cart';
export const MAX_QTY = 99;

function normalizeCartItem(raw: unknown): CartItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const entry = raw as Record<string, unknown>;

  const code = String(entry.code ?? '').trim();
  if (!code) return null;

  const numQty = Math.floor(Number(entry.qty));
  const price = Number(entry.price);

  return {
    ...entry,
    code,
    name: String(entry.name ?? 'Без названия'),
    price: Number.isFinite(price) ? Math.max(0, price) : 0,
    qty: Number.isFinite(numQty) ? Math.min(Math.max(numQty, 1), MAX_QTY) : 1,
    category: String(entry.category ?? '').trim(),
    image: String(entry.image ?? '').trim(),
  } as CartItem;
}

function readCart(): CartItem[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(CART_KEY) ?? 'null');
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeCartItem).filter((item): item is CartItem => Boolean(item));
  } catch {
    return [];
  }
}

let cart: CartItem[] = typeof window !== 'undefined' ? readCart() : [];
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function saveCart(next: CartItem[]) {
  cart = next;
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
  } catch (error) {
    console.error(error);
  }
  emit();
}

function onStorage(event: StorageEvent) {
  if (event.key === CART_KEY) {
    cart = readCart();
    emit();
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1 && typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

export function useCart(): CartItem[] {
  return useSyncExternalStore(
    subscribe,
    () => cart,
    () => cart
  );
}

export function getCart(): CartItem[] {
  return cart;
}

export function addToCart(product: Product | Record<string, unknown>) {
  if (!product || typeof product !== 'object') return;

  const code = String(product.code ?? '').trim();
  if (!code) return;

  const next = cart.map(item => ({ ...item }));
  const item = next.find(entry => entry.code === code);
  const price = Number(product.price);

  if (item) {
    item.qty = Math.min(item.qty + 1, MAX_QTY);

    if (!item.category && product.category) {
      item.category = String(product.category).trim();
    }
    if (!item.image && product.image) {
      item.image = String(product.image).trim();
    }
  } else {
    next.push({
      code,
      name: String(product.name ?? 'Без названия'),
      price: Number.isFinite(price) ? Math.max(0, price) : 0,
      qty: 1,
      category: String(product.category ?? '').trim(),
      image: String(product.image ?? '').trim(),
    });
  }

  saveCart(next);
}

export function setQty(code: string, qty: number) {
  const itemCode = String(code ?? '').trim();
  const numQty = Math.floor(Number(qty));

  if (!Number.isFinite(numQty) || numQty <= 0) {
    removeFromCart(itemCode);
    return;
  }

  const next = cart.map(item => ({ ...item }));
  const item = next.find(entry => entry.code === itemCode);
  if (!item) return;

  item.qty = Math.min(Math.max(numQty, 1), MAX_QTY);
  saveCart(next);
}

export function removeFromCart(code: string) {
  const itemCode = String(code ?? '').trim();
  saveCart(cart.filter(item => item.code !== itemCode));
}

export function clearCart() {
  saveCart([]);
}

export function saveCartItems(next: CartItem[]) {
  saveCart(next.map(item => ({ ...item })));
}

export function getTotals(items: CartItem[] = cart) {
  let count = 0;
  let total = 0;

  for (const item of items) {
    const qty = Math.max(0, Math.floor(Number(item?.qty) || 0));
    const price = Math.max(0, Number(item?.price) || 0);
    count += qty;
    total += qty * price;
  }

  return { count, total };
}
