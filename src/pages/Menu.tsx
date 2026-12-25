import { useEffect, useMemo, useRef, useState } from 'react';
import { ENDPOINTS, getJson } from '../api/client';
import type { Product } from '../api/types';
import { addToCart, getTotals, setQty, useCart } from '../store/cart';
import { formatPrice, normalizeText } from '../utils/format';

const CATEGORIES = ['Все', 'Выпечка', 'Напитки', 'Десерты', 'Заготовки', 'Полуфабрикаты'] as const;

type Props = {
  employeeId: string;
  onNavigate: (screen: 'cart' | 'orders') => void;
  onLogout: () => void;
};

function ProductControls({ product, qty }: { product: Product; qty: number }) {
  const [draft, setDraft] = useState(String(qty));
  const inputRef = useRef<HTMLInputElement>(null);
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) setDraft(String(qty));
  }, [qty]);

  const code = String(product.code ?? '').trim();

  if (qty === 0) {
    return (
      <div className="card-controls">
        <button type="button" className="card-btn" onClick={() => addToCart(product)}>
          + В корзину
        </button>
      </div>
    );
  }

  const applyQty = (nextQty: number) => {
    const clamped = Math.min(Math.max(nextQty, 1), 99);
    if (clamped === qty) return;
    setQty(code, clamped);
  };

  const commitQty = () => {
    const digits = draft.replace(/\D/g, '');
    const nextQty = Number(digits);

    if (!digits || !Number.isFinite(nextQty) || nextQty < 1) {
      setDraft(String(qty));
      return;
    }

    const clamped = Math.min(nextQty, 99);
    setDraft(String(clamped));
    applyQty(clamped);
  };

  return (
    <div className="card-controls">
      <div className="card-quantity-counter">
        <button
          type="button"
          className="card-counter-btn"
          aria-label="Уменьшить количество"
          onClick={() => setQty(code, qty - 1)}
        >
          −
        </button>
        <input
          ref={inputRef}
          type="text"
          className="card-counter-value"
          value={draft}
          inputMode="numeric"
          autoComplete="off"
          spellCheck={false}
          aria-label="Количество товара"
          title="Введите количество от 1 до 99"
          onFocus={() => {
            focusedRef.current = true;
            inputRef.current?.select();
          }}
          onChange={event => {
            let digits = event.target.value.replace(/\D/g, '');
            if (digits.length > 2) digits = String(Math.min(Number(digits), 99));
            setDraft(digits);
            const nextQty = Number(digits);
            if (digits && Number.isFinite(nextQty) && nextQty >= 1) applyQty(nextQty);
          }}
          onKeyDown={event => {
            if (event.key === 'Enter') {
              event.preventDefault();
              commitQty();
              inputRef.current?.select();
            } else if (event.key === 'Escape') {
              setDraft(String(qty));
              focusedRef.current = false;
              inputRef.current?.blur();
            }
          }}
          onBlur={() => {
            focusedRef.current = false;
            commitQty();
          }}
        />
        <button
          type="button"
          className="card-counter-btn"
          aria-label="Увеличить количество"
          disabled={qty >= 99}
          onClick={() => setQty(code, qty + 1)}
        >
          +
        </button>
      </div>
    </div>
  );
}

function ProductImage({ product }: { product: Product }) {
  const hasImage = typeof product.image === 'string' && product.image.trim() !== '';
  const code = String(product.code ?? '').trim();
  const [failed, setFailed] = useState(false);

  return (
    <div className="card-image">
      {hasImage && code && !failed && (
        <img
          src={`${ENDPOINTS.image}?code=${encodeURIComponent(code)}`}
          alt={product.name ?? 'Товар'}
          decoding="async"
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}

export default function MenuPage({ employeeId, onNavigate, onLogout }: Props) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [activeCategory, setActiveCategory] = useState<string>('Все');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const cart = useCart();
  const { count: cartCount } = getTotals(cart);

  const idRowRef = useRef<HTMLDivElement>(null);
  const buttonsRowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadMenu() {
      setLoading(true);
      setLoadError(false);
      try {
        const { response, data } = await getJson<Product[]>(ENDPOINTS.menu);
        if (cancelled) return;
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        if (!Array.isArray(data)) throw new Error('Некорректный формат ответа API');
        setProducts(data);
      } catch (error) {
        console.error('Ошибка загрузки меню:', error);
        if (!cancelled) setLoadError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadMenu();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 200);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const idRow = idRowRef.current;
    const buttonsRow = buttonsRowRef.current;
    if (!idRow || !buttonsRow) return;

    const update = () => {
      const root = document.documentElement.style;
      root.setProperty('--menu-sticky-top-buttons', `${idRow.offsetHeight}px`);
      root.setProperty('--menu-sticky-top-search', `${idRow.offsetHeight + buttonsRow.offsetHeight}px`);
    };

    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null;
    observer?.observe(idRow);
    observer?.observe(buttonsRow);
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    update();

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  const filteredProducts = useMemo(() => {
    const category = normalizeText(activeCategory);
    const base = !category || category === 'все'
      ? products
      : products.filter(product => normalizeText(product.category) === category);

    const query = normalizeText(debouncedSearch);
    if (!query) return base;

    const words = query.split(/\s+/);
    return base.filter(product => {
      const name = normalizeText(product.name);
      return words.every(word => name.includes(word));
    });
  }, [products, activeCategory, debouncedSearch]);

  const emptyText = normalizeText(debouncedSearch) ? 'Ничего не найдено' : 'Пока нет доступных товаров.';

  return (
    <div className="container">
      <div className="menu">
        <div>
          <div className="id-mobile" ref={idRowRef}>
            <h1 className="menu-title">МЕНЮ</h1>
            <div className="mobile-auth-controls">
              <span className="menu-user-id" id="mobileId">ID: {employeeId}</span>
              <button
                type="button"
                className="logout-button"
                aria-label="Выйти"
                title="Выйти"
                onClick={onLogout}
              >
                <svg
                  className="logout-icon"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
              </button>
            </div>
          </div>
          <ul className="menu-tabs">
            {CATEGORIES.map(category => (
              <li
                key={category}
                className={activeCategory === category ? 'active' : undefined}
                onClick={() => setActiveCategory(category)}
              >
                {category}
              </li>
            ))}
          </ul>
        </div>

        <div className="menu-user-actions">
          <div className="menu-user-buttons" ref={buttonsRowRef}>
            <button type="button" className="button" onClick={() => onNavigate('orders')}>
              Заказы
              <img src="/img/history.png" alt="" className="img-shop" />
            </button>
            <button type="button" className="button cart-link" onClick={() => onNavigate('cart')}>
              <span className="ripple-layer" aria-hidden="true" />
              Корзина
              <span className="cart-badge" hidden={cartCount === 0}>{cartCount}</span>
              <img src="/img/bigshop.png" alt="" className="img-shop" />
            </button>
          </div>

          <div className="menu-user-top">
            <span className="menu-user-id">ID: {employeeId}</span>
            <button
              type="button"
              className="logout-button"
              aria-label="Выйти"
              title="Выйти"
              onClick={onLogout}
            >
              <svg
                className="logout-icon"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      <div className="menu-search">
        <input
          id="index-search"
          type="text"
          placeholder="Поиск"
          aria-label="Поиск по меню"
          value={search}
          onChange={event => setSearch(event.target.value)}
        />
      </div>

      <div className="cards-grid">
        {loading && Array.from({ length: 8 }).map((_, index) => (
          <div className="card card-skeleton" aria-hidden="true" key={index}>
            <div className="card-image skeleton-box" />
            <div className="card-content">
              <div className="skeleton-line skeleton-title" />
              <div className="card-footer">
                <div className="skeleton-line skeleton-price" />
                <div className="skeleton-line skeleton-btn" />
              </div>
            </div>
          </div>
        ))}

        {!loading && loadError && <p>Не удалось загрузить меню.</p>}

        {!loading && !loadError && filteredProducts.length === 0 && <p>{emptyText}</p>}

        {!loading && !loadError && filteredProducts.map((product, index) => {
          const code = String(product.code ?? '').trim();
          const category = String(product.category ?? '').trim();
          const numericPrice = Number(product.price);
          const cartItem = cart.find(item => item.code === code);
          const qty = cartItem ? cartItem.qty : 0;

          return (
            <div className="card" key={code || `${product.name ?? 'product'}-${index}`}>
              {category && <span className="card-category">{category}</span>}
              <ProductImage product={product} />
              <div className="card-content">
                <h3 className="card-title" title={String(product.name ?? 'Без названия')}>
                  {product.name ?? 'Без названия'}
                </h3>
                <div className="card-footer">
                  <p className="card-price">
                    {Number.isFinite(numericPrice) ? formatPrice(numericPrice) : 'Цена не указана'}
                  </p>
                  <ProductControls product={product} qty={qty} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
