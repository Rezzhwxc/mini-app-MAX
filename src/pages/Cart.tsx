import { useEffect, useMemo, useRef, useState } from 'react';
import { ENDPOINTS, getJson, postJson } from '../api/client';
import type { CartItem, Location, Product } from '../api/types';
import ConfirmModal from '../components/ConfirmModal';
import SessionHeader from '../components/SessionHeader';
import {
  clearCart,
  getCart,
  getTotals,
  MAX_QTY,
  removeFromCart,
  saveCartItems,
  setQty,
  useCart,
} from '../store/cart';
import { formatPrice, normalizeText, sanitizeSingleLine, toFiniteNumber } from '../utils/format';
import { getWebApp } from '../utils/maxBridge';

const MAX_COMMENT_LENGTH = 200;
const COMPACT_RESULTS_LIMIT = 8;
const FALLBACK_CABINETS: Location[] = [
  { code: '225', name: '225', territory: '' },
  { code: '415', name: '415', territory: '' },
  { code: '110', name: '110', territory: '' },
];

type Props = {
  employeeId: string;
  onNavigate: (screen: 'menu') => void;
  onLogout: () => void;
  onSessionExpired: () => void;
};

type ConfirmState = {
  title: string;
  text: string;
  confirmText: string;
  cancelText: string | null;
  danger: boolean;
  onConfirm: () => void;
};

type ReceiptData = {
  items: CartItem[];
  count: number;
  total: number;
  orderNumber: string;
  comment: string;
};

type CreateOrderResponse = {
  success?: boolean;
  error?: string;
  message?: string;
  orderNumber?: string | number;
  orderId?: string | number;
};

function getProductImageUrl(item: CartItem): string {
  const code = sanitizeSingleLine(item.code);
  const hasImage = item.hasImage === true
    || (item.hasImage === undefined && typeof item.image === 'string' && item.image.trim() !== '');

  if (code && hasImage) {
    return `${ENDPOINTS.image}?code=${encodeURIComponent(code)}`;
  }

  return '/img/image.png';
}

function normalizeCabinetQuery(value: unknown): string {
  return normalizeText(value)
    .replaceAll('.', '')
    .replace(/\s+/g, ' ')
    .trim();
}

function getCabinetLabel(cabinet: Location): string {
  const code = String(cabinet.code ?? '').trim();
  const name = String(cabinet.name ?? '').trim();
  return name || code;
}

function parseLocations(data: unknown[]): Location[] {
  return data
    .map(item => {
      if (typeof item === 'string') {
        const val = sanitizeSingleLine(item);
        return val ? { code: val, name: val, territory: '' } : null;
      }
      const source = item as Record<string, unknown>;
      const code = sanitizeSingleLine(source?.code ?? source?.Код);
      const name = sanitizeSingleLine(source?.name ?? source?.Наименование ?? code);
      const territory = sanitizeSingleLine(source?.territory ?? source?.Территория);
      if (!code && !name) return null;
      return {
        code: code || name,
        name: name || code,
        territory,
      };
    })
    .filter((item): item is Location => Boolean(item));
}

function CartItemRow({
  item,
  onQtyChange,
  onRemove,
}: {
  item: CartItem;
  onQtyChange: (code: string, qty: number) => void;
  onRemove: (code: string) => void;
}) {
  const imageUrl = getProductImageUrl(item);
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const [draft, setDraft] = useState(String(item.qty));
  const [prevQty, setPrevQty] = useState(item.qty);
  const imageSrc = failedImageUrl === imageUrl ? '/img/image.png' : imageUrl;

  if (item.qty !== prevQty) {
    setPrevQty(item.qty);
    setDraft(String(item.qty));
  }

  const category = String(item.category ?? '').trim();
  const totalPrice = formatPrice(Math.max(0, toFiniteNumber(item.price, 0)) * item.qty);
  const unitPrice = formatPrice(item.price);

  return (
    <article className="basket-item" data-code={item.code}>
      <img
        src={imageSrc}
        alt={item.name}
        className="basket-item-image"
        decoding="async"
        onError={() => setFailedImageUrl(imageUrl)}
      />

      <div className="basket-item-info">
        {category && <span className="basket-item-category">{category}</span>}
        <h3 className="basket-item-title">{item.name}</h3>
        <p className="basket-item-unit-label">Цена за шт.</p>
      </div>

      <div className="quantity-counter" aria-label="Количество товара">
        <button
          type="button"
          className="counter-btn minus"
          aria-label="Уменьшить количество"
          onClick={() => onQtyChange(item.code, item.qty - 1)}
        >
          −
        </button>

        <input
          type="number"
          className="counter-input"
          value={draft}
          min={1}
          max={MAX_QTY}
          aria-label={`Количество: ${item.name}`}
          onChange={event => setDraft(event.target.value)}
          onBlur={() => {
            const parsed = Number(draft);
            const nextQty = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
            setDraft(String(Math.min(Math.max(Math.floor(nextQty), 1), MAX_QTY)));
            onQtyChange(item.code, nextQty);
          }}
          onKeyDown={event => {
            if (event.key === 'Enter') {
              event.preventDefault();
              (event.target as HTMLInputElement).blur();
            }
          }}
        />

        <button
          type="button"
          className="counter-btn plus"
          aria-label="Увеличить количество"
          onClick={() => onQtyChange(item.code, item.qty + 1)}
        >
          +
        </button>
      </div>

      <div className="basket-item-details">
        <button
          type="button"
          className="remove-item"
          aria-label={`Удалить ${item.name} из корзины`}
          onClick={() => onRemove(item.code)}
        >
          <svg
            className="remove-item-icon"
            width="18"
            height="18"
            viewBox="0 0 18 18"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="9" cy="9" r="7.4" stroke="currentColor" strokeWidth="1.2" />
            <path
              d="M6.6 6.6L11.4 11.4M11.4 6.6L6.6 11.4"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          </svg>
        </button>

        <p className="basket-item-total">{totalPrice}</p>

        {item.qty > 1 && <p className="basket-item-unit-price">{unitPrice}</p>}
      </div>
    </article>
  );
}

export default function CartPage({ employeeId, onNavigate, onLogout, onSessionExpired }: Props) {
  const cart = useCart();
  const { count, total } = getTotals(cart);

  const [comment, setComment] = useState('');
  const [cabinets, setCabinets] = useState<Location[]>([]);
  const [isLoadingCabinets, setIsLoadingCabinets] = useState(true);
  const [cabinetInput, setCabinetInput] = useState('');
  const [location, setLocation] = useState('');
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const locationInputRef = useRef<HTMLInputElement>(null);
  const optionsListRef = useRef<HTMLUListElement>(null);

  // Дополняем позиции корзины категорией и признаком картинки из меню.
  useEffect(() => {
    const current = getCart();
    if (!current.some(item => !item.category || !item.image || item.hasImage === undefined)) return;

    let cancelled = false;
    (async () => {
      try {
        const { response, data: products } = await getJson<Product[]>(ENDPOINTS.menu);
        if (cancelled || !response.ok || !Array.isArray(products)) return;

        const byCode = new Map(products.map(product => [String(product.code ?? ''), product]));
        let changed = false;

        const updated = getCart().map(item => {
          const product = byCode.get(String(item.code));
          if (!product) return item;

          const next = { ...item };
          if (!next.category && product.category) {
            next.category = String(product.category).trim();
            changed = true;
          }

          const hasProductImage = typeof product.image === 'string' && product.image.trim() !== '';
          if (next.hasImage !== hasProductImage) {
            next.hasImage = hasProductImage;
            changed = true;
          }

          const expectedUrl = hasProductImage
            ? `${ENDPOINTS.image}?code=${encodeURIComponent(String(next.code))}`
            : '/img/image.png';
          if (next.image !== expectedUrl) {
            next.image = expectedUrl;
            changed = true;
          }

          return next;
        });

        if (changed) saveCartItems(updated);
      } catch (error) {
        console.warn('Не удалось дополнить данные корзины:', error);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { response, data } = await getJson<unknown[]>(ENDPOINTS.locations);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        if (!Array.isArray(data)) throw new Error('Некорректный формат списка кабинетов');
        if (!cancelled) setCabinets(parseLocations(data));
      } catch (error) {
        console.error('Ошибка загрузки кабинетов:', error);
        if (!cancelled) setCabinets(FALLBACK_CABINETS);
      } finally {
        if (!cancelled) setIsLoadingCabinets(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onDocClick = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOptionsOpen(false);
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  const locked = Boolean(confirmState) || Boolean(receipt);
  useEffect(() => {
    document.body.style.overflow = locked ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [locked]);

  useEffect(() => {
    if (!receipt) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setReceipt(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [receipt]);

  useEffect(() => {
    const app = getWebApp();
    if (!app || cart.length === 0) return;
    app.enableClosingConfirmation?.();
    return () => {
      app.disableClosingConfirmation?.();
    };
  }, [cart.length]);

  const filteredCabinets = useMemo(() => {
    const normalizedFilter = normalizeCabinetQuery(cabinetInput);
    const words = normalizedFilter ? normalizedFilter.split(' ') : [];
    if (words.length === 0) return cabinets;

    return cabinets.filter(cab => {
      const haystack = normalizeCabinetQuery(`${cab.code} ${cab.name} ${cab.territory}`);
      const compactHaystack = haystack.replace(/[\s/]/g, '');
      return words.every(word => {
        const compactWord = word.replace(/[\s/]/g, '');
        return haystack.includes(word) || (compactWord !== '' && compactHaystack.includes(compactWord));
      });
    });
  }, [cabinets, cabinetInput]);

  const selectCabinet = (cabinet: Location) => {
    setCabinetInput(sanitizeSingleLine(getCabinetLabel(cabinet)));
    setLocation(sanitizeSingleLine(cabinet.code));
    locationInputRef.current?.focus({ preventScroll: true });
    setOptionsOpen(false);
  };

  const handleLocationInput = (text: string) => {
    const exactMatch = cabinets.find(
      cabinet => normalizeCabinetQuery(cabinet.code) === normalizeCabinetQuery(text)
        || normalizeCabinetQuery(cabinet.name) === normalizeCabinetQuery(text)
    );
    setLocation(sanitizeSingleLine(exactMatch ? exactMatch.code : text));
    setCabinetInput(text);
    setOptionsOpen(true);
  };

  const handleListKeyDown = (event: React.KeyboardEvent<HTMLUListElement>) => {
    if (event.key === 'Escape') {
      setOptionsOpen(false);
      locationInputRef.current?.focus({ preventScroll: true });
      return;
    }

    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;

    const tiles = [...(optionsListRef.current?.querySelectorAll<HTMLElement>('.cabinet-tile') ?? [])];
    if (!tiles.length) return;

    const currentIndex = tiles.indexOf(document.activeElement as HTMLElement);
    const nextIndex = event.key === 'ArrowDown'
      ? Math.min(currentIndex + 1, tiles.length - 1)
      : Math.max(currentIndex - 1, 0);
    event.preventDefault();

    if (nextIndex === 0 && event.key === 'ArrowUp' && currentIndex <= 0) {
      locationInputRef.current?.focus({ preventScroll: true });
      return;
    }

    tiles[nextIndex]?.focus();
  };

  const closeConfirm = (result: boolean) => {
    const current = confirmState;
    setConfirmState(null);
    if (result && current) current.onConfirm();
  };

  const handleClearCart = () => {
    if (getCart().length === 0) return;
    setConfirmState({
      title: 'Очистить корзину?',
      text: 'Все товары будут удалены из корзины.',
      confirmText: 'Очистить',
      cancelText: 'Отмена',
      danger: true,
      onConfirm: () => clearCart(),
    });
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const currentCart = getCart();
    if (currentCart.length === 0) return;

    const locationValue = sanitizeSingleLine(location);
    if (!locationValue) {
      locationInputRef.current?.focus();
      return;
    }

    const commentValue = sanitizeSingleLine(comment).slice(0, MAX_COMMENT_LENGTH);
    const totals = getTotals(currentCart);

    setSubmitting(true);
    try {
      const { response, data: result } = await postJson<CreateOrderResponse>(ENDPOINTS.createOrder, {
        location: locationValue,
        comment: commentValue,
        items: currentCart.map(item => ({
          code: sanitizeSingleLine(item.code),
          qty: Math.min(Math.max(Math.floor(Number(item.qty)) || 1, 1), MAX_QTY),
        })),
      });

      if (response.status === 401) {
        setConfirmState({
          title: 'Нужен вход',
          text: 'Сессия входа истекла. Войдите по ID на странице меню.',
          confirmText: 'Понятно',
          cancelText: null,
          danger: false,
          onConfirm: onSessionExpired,
        });
        return;
      }

      if (!response.ok || result?.success === false) {
        throw new Error(result?.error || result?.message || 'Ошибка при создании заказа в 1С');
      }

      const orderNumber = String(result?.orderNumber ?? result?.orderId ?? '').trim();
      setReceipt({
        items: currentCart.map(item => ({ ...item })),
        count: totals.count,
        total: totals.total,
        orderNumber,
        comment: commentValue,
      });
      setComment('');
      clearCart();
    } catch (error) {
      console.error('Ошибка оформления заказа:', error);
      const message = error instanceof TypeError
        ? 'Проверьте соединение с сервером и попробуйте ещё раз.'
        : ((error as Error)?.message || 'Проверьте соединение с сервером.');

      setConfirmState({
        title: 'Не удалось оформить заказ',
        text: message,
        confirmText: 'Закрыть',
        cancelText: null,
        danger: true,
        onConfirm: () => {},
      });
    } finally {
      setSubmitting(false);
    }
  };

  const isCompact = filteredCabinets.length <= COMPACT_RESULTS_LIMIT;
  const showLoadingCabinets = isLoadingCabinets && cabinets.length === 0;

  return (
    <main className="basket-page">
      <div className="container basket-container">
        <header className="basket-header">
          <div className="page-header-row">
            <h1 className="basket-title">Корзина</h1>
            <SessionHeader employeeId={employeeId} onLogout={onLogout} />
          </div>

          <a
            href="#menu"
            className="back-to-menu"
            onClick={event => {
              event.preventDefault();
              onNavigate('menu');
            }}
          >
            <span>Вернуться в меню</span>
          </a>
        </header>

        <div className="basket-content">
          <section className="cart-items-panel" aria-labelledby="cart-panel-title">
            <div className="cart-panel-header">
              <h2 id="cart-panel-title" className="cart-panel-title">Товары в корзине</h2>
              <button
                type="button"
                className="clear-cart"
                disabled={cart.length === 0}
                onClick={handleClearCart}
              >
                <span>Очистить</span>
                <img width={12} height={12} className="clear-cart-icon" src="/img/binn.png" alt="" />
              </button>
            </div>
            <div className="cart-items-list">
              {cart.length === 0 ? (
                <p className="cart-empty">Корзина пуста</p>
              ) : (
                cart.map(item => (
                  <CartItemRow
                    key={item.code}
                    item={item}
                    onQtyChange={(code, qty) => setQty(code, qty)}
                    onRemove={code => removeFromCart(code)}
                  />
                ))
              )}
            </div>
          </section>

          <aside className="order-summary" aria-label="Итог заказа">
            <div className="order-total">
              <h2 className="order-total-title">Итого:</h2>
              <p className="order-total-price">{formatPrice(total)}</p>
            </div>

            <div className="cart-count">
              <p className="cart-count-label">Товаров в корзине:</p>
              <p className="cart-count-value">{count} шт.</p>
            </div>

            <form className="checkout-form" onSubmit={handleSubmit}>
              <label htmlFor="delivery-location-input" className="delivery-label">
                Куда привезти заказ?
              </label>

              <div className="custom-select-wrapper" ref={wrapperRef}>
                <input
                  ref={locationInputRef}
                  type="text"
                  id="delivery-location-input"
                  className="delivery-select"
                  placeholder="Кабинет"
                  autoComplete="off"
                  role="combobox"
                  aria-autocomplete="list"
                  aria-expanded={optionsOpen}
                  aria-controls="delivery-options-list"
                  value={cabinetInput}
                  onFocus={() => setOptionsOpen(true)}
                  onChange={event => handleLocationInput(event.target.value)}
                  onKeyDown={event => {
                    if (event.key === 'Escape') {
                      setOptionsOpen(false);
                      return;
                    }
                    if (event.key === 'ArrowDown') {
                      const firstTile = optionsListRef.current?.querySelector<HTMLElement>('.cabinet-tile');
                      if (firstTile) {
                        event.preventDefault();
                        firstTile.focus();
                      }
                    }
                  }}
                />
                <ul
                  ref={optionsListRef}
                  className={`custom-options-list${optionsOpen ? ' active' : ''}${isCompact || showLoadingCabinets ? ' is-compact' : ''}`}
                  id="delivery-options-list"
                  role="listbox"
                  aria-label="Кабинеты"
                  onKeyDown={handleListKeyDown}
                >
                  {showLoadingCabinets ? (
                    <li className="cabinet-empty">Загрузка кабинетов...</li>
                  ) : filteredCabinets.length === 0 ? (
                    <li className="cabinet-empty">Не найдено</li>
                  ) : (
                    filteredCabinets.map(cabinet => {
                      const label = getCabinetLabel(cabinet);
                      const isSelected = Boolean(location) && location === cabinet.code;
                      const title = cabinet.territory
                        ? `${label} (${cabinet.code}) — ${cabinet.territory}`
                        : (cabinet.name && cabinet.name !== cabinet.code ? `${cabinet.name} (${cabinet.code})` : label);

                      return (
                        <li
                          key={`${cabinet.code}-${cabinet.name}`}
                          className={`cabinet-tile${isSelected ? ' is-selected' : ''}`}
                          tabIndex={0}
                          role="option"
                          aria-selected={isSelected}
                          title={title}
                          onClick={() => selectCabinet(cabinet)}
                          onKeyDown={event => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              selectCabinet(cabinet);
                            }
                          }}
                        >
                          {label}
                        </li>
                      );
                    })
                  )}
                </ul>
              </div>

              <div className="order-comment-block">
                <div className="order-comment-header">
                  <label htmlFor="orderComment" className="order-comment-label">Комментарий к заказу</label>
                </div>
                <textarea
                  id="orderComment"
                  name="comment"
                  className="order-comment-textarea"
                  rows={3}
                  maxLength={MAX_COMMENT_LENGTH}
                  placeholder="Например: позвонить при доставке"
                  value={comment}
                  onChange={event => setComment(event.target.value)}
                />
                <div className="order-comment-meta">
                  <span id="orderCommentCounter" className="order-comment-counter">
                    {comment.length} / {MAX_COMMENT_LENGTH}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                className="checkout-button"
                disabled={cart.length === 0 || submitting}
              >
                <span>{submitting ? 'Отправка...' : 'Заказать'}</span>
              </button>
            </form>
          </aside>
        </div>

        {receipt && (
          <div
            className="receipt-overlay"
            onClick={event => {
              if (event.target === event.currentTarget) setReceipt(null);
            }}
          >
            <section className="receipt" role="dialog" aria-modal="true" aria-labelledby="receipt-title">
              <div className="receipt-success-icon">
                <img src="/img/check-mark.png" alt="" className="receipt-success-image" />
              </div>

              <h2 className="receipt-title" id="receipt-title">Заказ оформлен</h2>

              {receipt.orderNumber && (
                <p className="receipt-number">
                  <span className="receipt-number-sign">№</span>
                  <span className="receipt-number-value">{receipt.orderNumber}</span>
                </p>
              )}

              <div className="receipt-panel">
                <div className="receipt-items">
                  {receipt.items.map((item, index) => (
                    <div className="receipt-item" key={`${item.code}-${index}`}>
                      <span className="receipt-item-name">{`${item.name} × ${item.qty}`}</span>
                      <span className="receipt-item-price">
                        {formatPrice(
                          Math.max(0, toFiniteNumber(item.price, 0))
                          * Math.max(0, toFiniteNumber(item.qty, 0))
                        )}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="receipt-summary">
                  <div className="receipt-count">
                    <span>Товаров</span>
                    <span className="receipt-count-value">{receipt.count} шт.</span>
                  </div>
                  <div className="receipt-total">
                    <span className="receipt-total-label">Итого</span>
                    <span className="receipt-total-price">{formatPrice(receipt.total)}</span>
                  </div>
                </div>
              </div>

              {receipt.comment.trim() && (
                <div className="receipt-comment">
                  <span className="receipt-comment-label">Комментарий</span>
                  <p className="receipt-comment-box">
                    <span className="receipt-comment-text">{receipt.comment.trim()}</span>
                  </p>
                </div>
              )}

              <a
                href="#menu"
                className="receipt-done-button"
                onClick={event => {
                  event.preventDefault();
                  setReceipt(null);
                  onNavigate('menu');
                }}
              >
                <span>Готово</span>
              </a>
            </section>
          </div>
        )}
      </div>

      {confirmState && (
        <ConfirmModal
          title={confirmState.title}
          text={confirmState.text}
          confirmText={confirmState.confirmText}
          cancelText={confirmState.cancelText}
          danger={confirmState.danger}
          onConfirm={() => closeConfirm(true)}
          onCancel={() => closeConfirm(false)}
        />
      )}
    </main>
  );
}
