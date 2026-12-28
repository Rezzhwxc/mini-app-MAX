import { useCallback, useEffect, useState } from 'react';
import './styles/App.css';

import { ENDPOINTS, getJson, postJson } from './api/client';
import type { AuthMethod, SessionInfo } from './api/types';
import ConfirmModal from './components/ConfirmModal';
import AuthPage from './pages/Auth';
import CartPage from './pages/Cart';
import MenuPage from './pages/Menu';
import OrdersPage from './pages/Orders';
import { getInitData, getWebApp, hasMaxInitData } from './utils/maxBridge';

type Screen = 'menu' | 'cart' | 'orders';

type AuthState =
  | { status: 'loading' }
  | { status: 'unauthorized'; mode: 'fallback' | 'max-bind' }
  | { status: 'authorized'; employeeId: string; authMethod: AuthMethod };

type MaxAuthResponse = {
  authorized?: boolean;
  employeeId?: string;
  authMethod?: string;
  code?: string;
};

function App() {
  const [auth, setAuth] = useState<AuthState>({ status: 'loading' });
  const [screen, setScreen] = useState<Screen>('menu');
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      const initData = getInitData();

      if (initData) {
        try {
          const { response, data } = await postJson<MaxAuthResponse>(ENDPOINTS.maxAuth, { initData });
          if (cancelled) return;

          if (response.ok && data?.authorized && data.employeeId) {
            setAuth({
              status: 'authorized',
              employeeId: data.employeeId,
              authMethod: 'max',
            });
            return;
          }

          if (response.status === 401 && data?.code === 'max_not_linked') {
            setAuth({ status: 'unauthorized', mode: 'max-bind' });
            return;
          }
        } catch (error) {
          console.error('Ошибка MAX-авторизации:', error);
        }

        if (!cancelled) setAuth({ status: 'unauthorized', mode: 'fallback' });
        return;
      }

      try {
        const { response, data } = await getJson<SessionInfo>(ENDPOINTS.me);
        if (cancelled) return;

        if (response.ok && data?.authorized && data.employeeId) {
          setAuth({
            status: 'authorized',
            employeeId: data.employeeId,
            authMethod: data.authMethod === 'max' ? 'max' : 'code',
          });
          return;
        }
      } catch {
        // Сервер недоступен — показываем экран входа.
      }

      if (!cancelled) setAuth({ status: 'unauthorized', mode: 'fallback' });
    }

    bootstrap();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    // Вне клиента MAX (обычный браузер) транспорт MAX Bridge недоступен:
    // любой вызов BackButton.show/hide даёт предупреждение в консоли.
    if (!hasMaxInitData()) return;

    const backButton = getWebApp()?.BackButton;
    if (!backButton) return;

    const handleBack = () => {
      setScreen(current => (current === 'menu' ? current : 'menu'));
    };

    if (auth.status !== 'authorized' || screen === 'menu') {
      backButton.hide?.();
      return;
    }

    backButton.show?.();
    backButton.onClick?.(handleBack);

    return () => {
      backButton.offClick?.(handleBack);
    };
  }, [auth.status, screen]);

  const handleAuthorized = useCallback((employeeId: string, authMethod: AuthMethod) => {
    setAuth({ status: 'authorized', employeeId, authMethod });
    setScreen('menu');
  }, []);

  const handleNavigate = useCallback((nextScreen: Screen) => {
    setScreen(nextScreen);
  }, []);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);

    let success = false;
    try {
      const initData = getInitData();
      const response = await fetch(ENDPOINTS.logout, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(initData ? { initData } : {}),
      });
      if (!response.ok && response.status !== 401) {
        throw new Error(`HTTP ${response.status}`);
      }
      success = true;
    } catch (error) {
      console.error('Не удалось выйти:', error);
    } finally {
      setLoggingOut(false);
    }

    if (success) {
      setAuth({ status: 'unauthorized', mode: 'fallback' });
      setScreen('menu');
    }
  };

  const confirmLogout = () => {
    setLogoutConfirmOpen(false);
    void handleLogout();
  };

  const handleSessionExpired = useCallback(() => {
    setAuth({ status: 'unauthorized', mode: 'fallback' });
    setScreen('menu');
  }, []);

  const requestLogout = useCallback(() => {
    setLogoutConfirmOpen(true);
  }, []);

  if (auth.status === 'loading') {
    return (
      <div className="auth-screen">
        <div className="auth-loading" role="status">
          <span className="spinner" aria-hidden="true" />
          <span>Загрузка...</span>
        </div>
      </div>
    );
  }

  if (auth.status === 'unauthorized') {
    return <AuthPage mode={auth.mode} onAuthorized={handleAuthorized} />;
  }

  const logoutWarning = auth.authMethod === 'max'
    ? 'Аккаунт MAX будет отвязан от ID сотрудника. При следующем входе потребуется снова подтвердить код на почту.'
    : 'Для продолжения работы потребуется снова войти по ID и подтвердить код на почту.';

  let page;
  if (screen === 'cart') {
    page = (
      <CartPage
        employeeId={auth.employeeId}
        onNavigate={handleNavigate}
        onLogout={requestLogout}
        onSessionExpired={handleSessionExpired}
      />
    );
  } else if (screen === 'orders') {
    page = (
      <OrdersPage
        employeeId={auth.employeeId}
        onNavigate={handleNavigate}
        onLogout={requestLogout}
        onSessionExpired={handleSessionExpired}
      />
    );
  } else {
    page = (
      <MenuPage
        employeeId={auth.employeeId}
        onNavigate={handleNavigate}
        onLogout={requestLogout}
      />
    );
  }

  return (
    <>
      {page}
      {logoutConfirmOpen && (
        <ConfirmModal
          title="Выйти из аккаунта?"
          text={logoutWarning}
          confirmText={loggingOut ? 'Выходим...' : 'Выйти'}
          cancelText="Отмена"
          danger
          onConfirm={confirmLogout}
          onCancel={() => setLogoutConfirmOpen(false)}
        />
      )}
    </>
  );
}

export default App;
