import { useState, useEffect } from 'react'
import './styles/App.css'

import AuthPage from './pages/Auth';
import MenuPage from './pages/Menu';
import CartPage from './pages/Cart';
import { Panel } from '@maxhub/max-ui';

import { validEmployeeId } from './utils/validators'

type Screen = 'auth' | 'menu' | 'cart';
type Toast = { text: string; key: number } | null;

function App() {
  const [currentScreen, setCurrentScreen] = useState<Screen>('auth');
  const [id, setId] = useState('');
  
  const [toast, setToast] = useState<Toast>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  const handleLogin = () => {
    const error = validEmployeeId(id);

    if (error) {
      setToast({ text: error, key: Date.now() });
      return;
    }

    setToast(null);
    setCurrentScreen('menu');
  };

  return (
    <>
      {toast && (
        <div className="toast" key={toast.key} role="alert">
          {toast.text}
        </div>
      )}

      <Panel className='auth-screen'>
        <h1>Авторизация</h1>

        <div className="login-card">
          <div className="middle">
            <p>Введите свой ID:</p>

            <input type="text" id='ID_user' placeholder='ID сотрудника'
              value={id} onChange={(e) => setId(e.target.value)} />
          </div>

          <button id='confirmId' onClick={handleLogin}>Войти</button>
        </div>
      </Panel>
    </>
  )
}

export default App