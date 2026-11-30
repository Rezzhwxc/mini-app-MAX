//Auth
import { useState } from 'react'
import { Panel } from '@maxhub/max-ui'
import { validEmployeeId } from '../utils/validators'

type Props = {
  onSuccess: (id: string) => void
  onError: (text: string) => void
}

export default function AuthPage({ onSuccess, onError }: Props) {
  const [id, setId] = useState('')

  const handleLogin = () => {
    const error = validEmployeeId(id)

    if (error) {
      onError(error)
      return
    }

    onSuccess(id.trim())
  }

  return (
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
  )
}