import { useEffect, useState } from 'react';
import { ENDPOINTS, getJson } from '../api/client';
import type { Order, OrderItem } from '../api/types';
import SessionHeader from '../components/SessionHeader';
import { getCart, MAX_QTY, saveCartItems } from '../store/cart';
import { formatPrice, normalizeText, toFiniteNumber } from '../utils/format';

type Props = {
  employeeId: string;
  onNavigate: (screen: 'menu' | 'cart') => void;
  onLogout: () => void;
  onSessionExpired: () => void;
};

type OrdersState =
  | { status: 'loading' }
  | { status: 'login' }
  | { status: 'error' }
  | { status: 'empty' }
  | { status: 'ready'; orders: Order[] };

function parseOrderDate(rawDate: unknown): Date | null {
  if (!rawDate) return null;
  const parsed = new Date(String(rawDate));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatOrderDate(rawDate: unknown): string {
  const parsed = parseOrderDate(rawDate);
  if (!parsed) return rawDate ? String(rawDate) : '';

  return parsed.toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatOrderDateTime(rawDate: unknown): string {
  const parsed = parseOrderDate(rawDate);
  if (!parsed) return rawDate ? String(rawDate) : '';

  return parsed.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getOrderNumber(order: Order): string {
  const raw = String(order.orderNumber ?? order.orderId ?? '').trim();
  return raw.replace(/^0+(?=\d)/, '');
}

function getStatusText(order: Order): string {
  const raw = order.status
    ?? order.statusName
    ?? order.state
    ?? order['Статус']
    ?? '';

  if (raw && typeof raw === 'object') {
    const value = raw as Record<string, unknown>;
    return String(value.name ?? value.title ?? value.value ?? '').trim();
  }

  return String(raw ?? '').trim();
}

function getStatusVariant(status: string): string {
  const value = normalizeText(status);
  if (!value) return 'neutral';

  if (
    value.includes('отмен') || value.includes('отказ') || value.includes('ошиб')
    || value.includes('cancel') || value.includes('error') || value.includes('fail')
  ) {
    return 'cancelled';
  }

  if (
    value.includes('возврат') || value.includes('возвращ') || value.includes('уточн')
    || value.includes('return') || value.includes('refund')
  ) {
    return 'return';
  }

  if (
    value.includes('готовит') || value.includes('работ') || value.includes('обработ')
    || value.includes('progress') || value.includes('process')
  ) {
    return 'progress';
  }

  if (
    value.includes('выдач') || value.includes('достав') || value.includes('готов')
    || value.includes('ready')
  ) {
    return 'ready';
  }

  if (
    value.includes('выполн') || value.includes('заверш') || value.includes('успешн')
    || value.includes('complete') || value.includes('done')
  ) {
    return 'done';
  }

  if (
    value.includes('нов') || value.includes('создан') || value.includes('рассмотр')
    || value.includes('new') || value.includes('created')
  ) {
    return 'new';
  }

  return 'neutral';
}

function getItemSum(item: OrderItem): number {
  if (item.sum !== undefined && item.sum !== null) {
    return Number(item.sum) || 0;
  }
  return (Number(item.price) || 0) * (Number(item.qty) || 0);
}

function OrdersStateView({
  variant,
  title,
  text,
  actionLabel,
  onAction,
}: {
  variant: 'loading' | 'login' | 'empty' | 'error';
  title: string;
  text: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  let icon: React.ReactNode;

  if (variant === 'loading') {
    icon = <span className="orders-state-spinner" aria-hidden="true" />;
  } else if (variant === 'login') {
    icon = <img className="orders-state-image" src="/img/user.png" alt="" width={64} height={64} />;
  } else if (variant === 'empty') {
    icon = (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5.6 8h12.8l-1 11.2a1.7 1.7 0 0 1-1.7 1.5H8.3a1.7 1.7 0 0 1-1.7-1.5L5.6 8Z" />
        <path d="M9 8V6.4a3 3 0 0 1 6 0V8" />
        <path d="M9.4 12.2h5.2" />
      </svg>
    );
  } else {
    icon = (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="8.4" />
        <path d="M12 7.8v4.8" />
        <circle cx="12" cy="16.1" r="0.9" fill="currentColor" stroke="none" />
      </svg>
    );
  }

  return (
    <section className={`orders-state orders-state--${variant}`} aria-live="polite">
      <div className="orders-state-icon" aria-hidden="true">{icon}</div>
      <h2 className="orders-state-title">{title}</h2>
      <p className="orders-state-text">{text}</p>
      {actionLabel && onAction && (
        <button type="button" className="orders-state-action" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </section>
  );
}

export default function OrdersPage({ employeeId, onNavigate, onLogout, onSessionExpired }: Props) {
  const [state, setState] = useState<OrdersState>({ status: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadOrdersHistory() {
      setState({ status: 'loading' });
      try {
        const { response, data } = await getJson<Order[] | { orders?: Order[] } | null>(
          `${ENDPOINTS.ordersHistory}?limit=20`
        );

        if (cancelled) return;

        if (response.status === 401) {
          setState({ status: 'login' });
          return;
        }

        if (!response.ok) {
          const errorData = data as { error?: string; message?: string } | null;
          throw new Error(errorData?.error || errorData?.message || `HTTP ${response.status}`);
        }

        const orders = Array.isArray(data)
          ? data
          : (data && Array.isArray(data.orders) ? data.orders : null);

        if (!orders) throw new Error('Некорректный формат истории заказов');

        if (orders.length === 0) {
          setState({ status: 'empty' });
        } else {
          setState({ status: 'ready', orders });
        }
      } catch (error) {
        console.error('Ошибка загрузки истории заказов:', error);
        if (!cancelled) setState({ status: 'error' });
      }
    }

    loadOrdersHistory();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const repeatOrder = (order: Order) => {
    const items = Array.isArray(order.items) ? order.items : [];
    if (!items.length) return;

    const cart = getCart().map(item => ({ ...item }));
    let added = 0;

    items.forEach(item => {
      const code = String(item.code ?? '').trim();
      if (!code) return;

      const qtyToAdd = Math.min(
        Math.max(Math.floor(toFiniteNumber(item.qty, 1)), 1),
        MAX_QTY
      );
      const existing = cart.find(entry => entry.code === code);

      if (existing) {
        existing.qty = Math.min(existing.qty + qtyToAdd, MAX_QTY);
        if (!existing.category && item.category) {
          existing.category = String(item.category).trim();
        }
        if (!existing.image && item.image) {
          existing.image = String(item.image).trim();
        }
      } else {
        cart.push({
          code,
          name: String(item.name ?? 'Товар'),
          price: Math.max(0, toFiniteNumber(item.price, 0)),
          qty: qtyToAdd,
          category: String(item.category ?? '').trim(),
          image: String(item.image ?? '').trim(),
        });
      }

      added += 1;
    });

    if (added > 0) {
      saveCartItems(cart);
      onNavigate('cart');
    }
  };

  return (
    <main className="orders-page">
      <div className="container">
        <header className="orders-header">
          <div className="page-header-row">
            <h1 className="orders-title">ЗАКАЗЫ</h1>
            <SessionHeader employeeId={employeeId} onLogout={onLogout} />
          </div>

          <a
            href="#menu"
            className="orders-back"
            onClick={event => {
              event.preventDefault();
              onNavigate('menu');
            }}
          >
            Вернуться в меню
          </a>
        </header>
      </div>

      <div className="container orders-content">
        <section className="orders-list">
          {state.status === 'loading' && (
            <OrdersStateView
              variant="loading"
              title="Загружаем заказы"
              text="Это займёт пару секунд."
            />
          )}

          {state.status === 'login' && (
            <OrdersStateView
              variant="login"
              title="Войдите в аккаунт"
              text="История заказов доступна после входа по ID."
              actionLabel="Войти по ID"
              onAction={onSessionExpired}
            />
          )}

          {state.status === 'error' && (
            <OrdersStateView
              variant="error"
              title="Не удалось загрузить заказы"
              text="Проверьте подключение к сети и попробуйте ещё раз."
              actionLabel="Повторить"
              onAction={() => setReloadKey(key => key + 1)}
            />
          )}

          {state.status === 'empty' && (
            <OrdersStateView
              variant="empty"
              title="Заказов пока нет"
              text="Когда вы оформите первый заказ, он появится здесь — с составом, статусом и суммой."
              actionLabel="Перейти в меню"
              onAction={() => onNavigate('menu')}
            />
          )}

          {state.status === 'ready' && state.orders.map((order, orderIndex) => {
            const orderNumber = getOrderNumber(order);
            const dateText = formatOrderDate(order.date);
            const statusText = getStatusText(order);
            const items = Array.isArray(order.items) ? order.items : [];
            const computedTotal = items.reduce((sum, item) => sum + getItemSum(item), 0);
            const commentText = String(order.comment ?? order.orderComment ?? '').trim();

            return (
              <article className="order-card" key={String(order.orderId ?? order.orderNumber ?? orderIndex)}>
                <div className="order-card-header">
                  <h2 className="order-card-title">
                    {orderNumber ? `Заказ № ${orderNumber}` : 'Заказ'}
                  </h2>
                  {dateText && (
                    <span className="order-card-date" title={formatOrderDateTime(order.date)}>
                      {dateText}
                    </span>
                  )}
                  <span className={`order-status order-status--${getStatusVariant(statusText)}`}>
                    {statusText || 'Без статуса'}
                  </span>
                  <button
                    type="button"
                    className="repeat-order"
                    disabled={items.length === 0}
                    onClick={() => repeatOrder(order)}
                  >
                    Повторить заказ
                  </button>
                </div>

                <div className="order-table">
                  <div className="order-table-header">
                    <span>Товары</span>
                    <span>Количество</span>
                    <span>Цена</span>
                  </div>
                  {items.map((item, itemIndex) => (
                    <div className="order-item" key={String(item.code ?? itemIndex)}>
                      <span>{String(item.name ?? item.code ?? 'Товар')}</span>
                      <span>{`${item.qty ?? 0} шт`}</span>
                      <span>{formatPrice(getItemSum(item))}</span>
                    </div>
                  ))}
                </div>

                {commentText && (
                  <div className="order-card-comment">
                    <span className="order-card-comment-label">Комментарий:</span>
                    <span className="order-card-comment-text">{commentText}</span>
                  </div>
                )}

                <div className="order-card-footer">
                  <span className="order-cabinet">
                    {order.cabinet ? `Кабинет ${order.cabinet}` : 'Кабинет не указан'}
                  </span>
                  <div className="order-total">
                    <span className="order-total-label">Итого:</span>
                    <strong className="order-total-price">
                      {formatPrice(order.total ?? computedTotal)}
                    </strong>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      </div>
    </main>
  );
}
