# Буфет НПК — мини-апп для МАКС

Перенос сайта студенческого буфета «НефтьПК» на React 19 + Vite + TypeScript с сохранением backend-логики (Express + 1С) и поддержкой авторизации через MAX Bridge.

## Возможности

- **Меню** — загрузка товаров из 1С, категории, поиск, счётчики количества и корзина.
- **Корзина** — изменение количества, удаление и очистка, выбор кабинета доставки, комментарий к заказу, оформление заказа в 1С и чек об успешном заказе.
- **История заказов** — список заказов со статусами, составом, суммой и комментарием, повтор заказа.
- **Авторизация через MAX** — `window.WebApp.initData` отправляется на сервер, подпись проверяется HMAC-SHA256, при успехе выдаётся HttpOnly cookie-сессия. При первом входе MAX-аккаунт привязывается к ID сотрудника через код на почту.
- **Fallback-вход** — по ID сотрудника с капчей и 8-значным кодом на почту (как в исходном сайте).

## Запуск

1. Установите зависимости:

   ```bash
   npm install
   ```

2. Создайте `.env.local` по образцу `.env.example` и заполните переменные (`ONEC_BASE_URL`, `API_LOGIN`, `API_PASSWORD`, `API_SECRET`, `SESSION_SECRET`, при необходимости `BOT_TOKEN`).

3. Запустите backend (порт по умолчанию `3000`):

   ```bash
   npm run server
   ```

4. Запустите фронтенд в режиме разработки (Vite проксирует `/api` на `http://localhost:3000`):

   ```bash
   npm run dev
   ```

5. Сборка и проверки:

   ```bash
   npm run build
   npm run lint
   ```

## Переменные окружения

| Переменная | Назначение |
| --- | --- |
| `ONEC_BASE_URL` | Базовый URL HTTP-сервиса 1С |
| `API_LOGIN`, `API_PASSWORD` | Учётные данные 1С для Basic-авторизации |
| `API_SECRET` | Заголовок `X-Api-Secret` для 1С |
| `PORT` | Порт backend-сервера (по умолчанию `3000`) |
| `SESSION_SECRET` | Секрет HMAC-подписи cookie `npk_session` |
| `COOKIE_SECURE` | `true` — устанавливать cookie только для HTTPS |
| `BOT_TOKEN` | Токен бота МАКС для проверки подписи `initData` |
| `MAX_LINKS_FILE` | Необязательный путь к JSON-файлу привязок MAX → сотрудник |

## Авторизация

### MAX Bridge

1. Страница подключает `https://st.max.ru/js/max-web-app.js` (`window.WebApp`).
2. Клиент отправляет `WebApp.initData` на `POST /api/auth/max`.
3. Сервер проверяет подпись (`HMAC_SHA256("WebAppData", BOT_TOKEN)` → `HMAC_SHA256(secret_key, launch_params)`) и `auth_date` (окно 1 час).
4. Если MAX-аккаунт уже привязан к сотруднику, выдаётся cookie-сессия, приложение открывает меню.
5. Если аккаунт не привязан (`401 { "code": "max_not_linked" }`), открывается экран привязки: ID сотрудника → код на почту (`/api/auth/max/request-code`) → подтверждение (`/api/auth/max/bind`). После успеха создаётся привязка в `data/max-links.json` и выдаётся сессия.
6. «Выйти» в MAX-сценарии удаляет привязку и очищает cookie, в fallback-сценарии — только очищает cookie.

### Fallback

Если `initData` отсутствует или MAX-авторизация недоступна, приложение использует вход по ID сотрудника: капча → код на почту (`/api/auth/code`) → подтверждение (`/api/auth/verify`).

## Структура проекта

```text
server.js               # Express-сервер: 1С-прокси, сессии, MAX-авторизация
src/
  api/                  # HTTP-клиент и типы ответов
  components/           # SessionHeader, ConfirmModal
  pages/                # Auth, Menu, Cart, Orders
  store/                # Корзина (localStorage + useSyncExternalStore)
  styles/               # CSS (базовые стили, меню, корзина, заказы)
  utils/                # Форматирование, валидация, MAX Bridge
public/img/             # Изображения интерфейса
```
