import { useState, useEffect } from 'react'
import './styles/App.css'

import AuthPage from './pages/Auth'
import MenuPage from './pages/Menu'
import CartPage from './pages/Cart'

type Screen = 'auth' | 'menu' | 'cart'
type Toast = { text: string; key: number } | null

function App() {
  const [currentScreen, setCurrentScreen] = useState<Screen>('auth')
  const [userId, setUserId] = useState('')
  const [toast, setToast] = useState<Toast>(null)

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 3000)
    return () => clearTimeout(timer)
  }, [toast])

  const showError = (text: string) => setToast({ text, key: Date.now() })

  const handleLogin = (id: string) => {
    setUserId(id)
    setToast(null)
    setCurrentScreen('menu')
  }

  return (
    <>
      {toast && (
        <div className="toast" key={toast.key} role="alert">
          {toast.text}
        </div>
      )}

      {currentScreen === 'auth' && (
        <AuthPage onSuccess={handleLogin} onError={showError} />
      )}
      {currentScreen === 'menu' && <MenuPage />}
      {currentScreen === 'cart' && <CartPage />}
    </>
  )
}

export default App