# Production-развёртывание мини-аппа `mini-app-MAX`

## Состав `deploy/`

| Файл | Назначение |
| --- | --- |
| `Caddyfile.prod` | Production-конфиг Caddy: HTTPS, статика SPA из `dist/`, прокси `/api/*` на `127.0.0.1:3000`, security-заголовки с учётом MAX |
| `api.env.example` | Шаблон production EnvironmentFile (только плейсхолдеры) |
| `mini-app-api.service` | Пример systemd-юнита для API |
| `README.md` | Эта инструкция |

Локальный `Caddyfile` в корне проекта остаётся тестовым (HTTP `:8080`, Windows-путь) и в production не используется.

## Схема размещения

- Код: `/opt/buffet/mini-app-MAX`
- Статика: `/opt/buffet/mini-app-MAX/dist` (результат `npm run build`)
- API: `127.0.0.1:3000` (мини-апп), `127.0.0.1:3001` занимает сайт `buffet-npk` на том же сервере
- Данные MAX: `/var/lib/buffet/mini-app-MAX/max-links.json` (запись разрешена только этому каталогу)
- Окружение: `/etc/buffet/mini-app-api.env`, владелец `root:root`, права `600`
- Сервис: системный пользователь `buffet`, домашний каталог `/var/lib/buffet`

> В production-каталоге проекта не должно быть `.env.local` с рабочими секретами: все переменные приходят из `EnvironmentFile` через systemd. `server.js` вызывает `dotenv.config({ path: ".env.local" })`, но dotenv **не перезаписывает** уже заданные переменные окружения, а при отсутствии файла просто ничего не делает.

## 1. Пользователь и каталоги

```bash
# Если пользователь ещё не создан (общий для сайта и мини-аппа):
sudo useradd --system --create-home --home-dir /var/lib/buffet --shell /usr/sbin/nologin buffet

sudo install -d -m 755 -o root -g root /opt/buffet
sudo install -d -m 700 -o root -g root /etc/buffet
sudo install -d -m 755 -o buffet -g buffet /opt/buffet/mini-app-MAX
# Каталог для привязок MAX → сотрудник (постоянный, с бэкапом)
sudo install -d -m 750 -o buffet -g buffet /var/lib/buffet/mini-app-MAX
```

## 2. Код и сборка

```bash
sudo -u buffet git clone https://github.com/Rezzhwxc/mini-app-MAX.git /opt/buffet/mini-app-MAX

cd /opt/buffet/mini-app-MAX
sudo -u buffet -H npm ci
sudo -u buffet -H npm run lint
sudo -u buffet -H npm run build
```

`npm run build` собирает SPA в `dist/` (хэшированные JS/CSS, шрифты, изображения). В `dist/` не попадают `server.js`, `.env*`, `data/` и логи.

Caddy работает под своим пользователем и должен иметь возможность читать `dist/`:

```bash
namei -l /opt/buffet/mini-app-MAX/dist/index.html
# все каталоги выше файла должны иметь o+x (обычно 755), файлы — o+r (обычно 644)
```

Для сборки `canvas` на сервере может понадобиться компилятор и библиотеки Cairo/Pango, если для вашей платформы нет готового бинарника. Проверьте установку заранее на тестовом сервере.

## 3. Production EnvironmentFile

```bash
sudo install -m 600 -o root -g root /opt/buffet/mini-app-MAX/deploy/api.env.example /etc/buffet/mini-app-api.env
sudo nano /etc/buffet/mini-app-api.env
```

Заполните:

| Переменная | Что указать |
| --- | --- |
| `ONEC_BASE_URL` | Реальный URL HTTP-сервиса 1С (желательно HTTPS), выдаёт администратор 1С |
| `API_LOGIN`, `API_PASSWORD` | Учётные данные 1С для Basic-авторизации |
| `API_SECRET` | Секрет заголовка `X-Api-Secret` |
| `SESSION_SECRET` | Новая случайная строка: `openssl rand -hex 48` (отдельная от сайта и от dev-окружения) |
| `HOST` | `127.0.0.1` |
| `PORT` | `3000` (не `3001`: порт `3001` у сайта) |
| `COOKIE_SECURE` | `true` (обязательно при работе за HTTPS) |
| `BOT_TOKEN` | Токен бота MAX, к которому привязан мини-апп (для проверки подписи `initData`) |
| `MAX_LINKS_FILE` | `/var/lib/buffet/mini-app-MAX/max-links.json` |

Проверьте права и владельца:

```bash
sudo chown root:root /etc/buffet/mini-app-api.env
sudo chmod 600 /etc/buffet/mini-app-api.env
sudo ls -l /etc/buffet/mini-app-api.env
```

Не коммитьте заполненный файл в Git и храните его резервную копию в менеджере секретов. Не копируйте на сервер локальный `.env.local`.

## 4. systemd

```bash
# При необходимости поправьте путь к node в ExecStart (command -v node)
sudo cp /opt/buffet/mini-app-MAX/deploy/mini-app-api.service /etc/systemd/system/mini-app-api.service
sudo systemctl daemon-reload
sudo systemctl enable --now mini-app-api
systemctl status mini-app-api --no-pager
journalctl -u mini-app-api -n 50 --no-pager
```

Проверьте, что порт слушается только на localhost:

```bash
ss -ltnp | grep ':3000'
# ожидается 127.0.0.1:3000, а не 0.0.0.0:3000 или *:3000
```

Проверьте, что каталог привязок доступен на запись: после первого входа с привязкой в `/var/lib/buffet/mini-app-MAX/` появится `max-links.json` с владельцем `buffet:buffet`. В логах не должно быть ошибки «Не удалось сохранить маппинг MAX-аккаунтов».

Файл `max-links.json` нужно регулярно бэкапить: без него всем пользователям придётся заново привязывать MAX через код на почту.

## 5. Caddy и MAX

```bash
sudo cp /opt/buffet/mini-app-MAX/deploy/Caddyfile.prod /etc/caddy/Caddyfile
sudo nano /etc/caddy/Caddyfile   # замените max-buffet.example.edu на реальный домен
sudo caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
sudo systemctl reload caddy
```

Вместо правки домена в файле можно задать переменные окружения Caddy `BUFFET_MAX_DOMAIN` и `BUFFET_MAX_API_PORT` (например, через override systemd для caddy).

Публичный HTTPS-адрес мини-аппа укажите в настройках мини-аппа MAX у бота. Домен должен резолвиться на сервер, порты 80/443 — быть открыты. CSP в `Caddyfile.prod` разрешает `https://st.max.ru`; если консоль клиента MAX сообщит о заблокированных CSP ресурсах MAX, добавьте нужные домены MAX в соответствующую директиву. `X-Frame-Options`/`frame-ancestors` намеренно не заданы, чтобы мини-апп открывался внутри MAX.

## 6. Проверка после запуска

```bash
curl -I https://<домен>/                         # 200, index.html с Cache-Control: no-cache
curl -I https://<домен>/assets/<js-файл>         # 200, immutable-кэш
curl -I https://<домен>/.env.local               # 404 (файла нет в dist)
curl -I https://<домен>/server.js                # 404
curl -s https://<домен>/api/menu                 # ответ API (проверка связи с 1С)
```

Сценарии в клиенте MAX: открытие мини-аппа по публичному HTTPS-адресу, автоматический вход, привязка нового MAX-аккаунта по коду, заказ, история, выход с отвязкой и повторный вход.

## 7. Обновление и откат

- Обновление: `git pull` (или доставка новой версии) → `npm ci` → `npm run lint && npm run build` → `sudo systemctl restart mini-app-api` → `sudo systemctl reload caddy`.
- Перед обновлением сохраните предыдущий `dist/` (например, `cp -a dist dist.prev`) для отката.
- Каталог `/var/lib/buffet/mini-app-MAX/` при обновлениях не трогать — это пользовательские данные привязок MAX.
