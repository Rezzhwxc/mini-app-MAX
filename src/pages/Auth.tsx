import { useCallback, useEffect, useRef, useState } from 'react';
import { ENDPOINTS, getJson, postJson } from '../api/client';
import type { AuthMethod } from '../api/types';
import { getInitData } from '../utils/maxBridge';
import { CODE_LENGTH, ID_MAX_LENGTH, ID_RE, validEmployeeId } from '../utils/validators';

type Props = {
  mode: 'fallback' | 'max-bind';
  onAuthorized: (employeeId: string, authMethod: AuthMethod) => void;
};

type Step = 'id' | 'code';

const RESEND_SECONDS = 60;
const AUTH_BUTTON_TEXT = 'Получить код на почту';
const CODE_HINT = 'Если такой сотрудник есть, код отправлен на его почту';
const CODE_TIMEOUT_HINT =
  '1С отвечает дольше обычного. Если письмо ещё не пришло, подождите немного или запросите код повторно.';

type ErrorResponse = { error?: string; field?: string; code?: string };

export default function AuthPage({ mode, onAuthorized }: Props) {
  const [step, setStep] = useState<Step>('id');
  const [employeeId, setEmployeeId] = useState('');
  const [pendingId, setPendingId] = useState('');

  const [captchaVisible, setCaptchaVisible] = useState(false);
  const [captcha, setCaptcha] = useState<{ captchaId: string; image: string } | null>(null);
  const [captchaInput, setCaptchaInput] = useState('');
  const [captchaLoading, setCaptchaLoading] = useState(false);
  const captchaLoadingRef = useRef(false);

  const [error, setError] = useState('');
  const [fieldError, setFieldError] = useState<string>('');
  const [sending, setSending] = useState(false);
  const [cooldownLeft, setCooldownLeft] = useState(0);

  const [codeDigits, setCodeDigits] = useState<string[]>(Array(CODE_LENGTH).fill(''));
  const [codeError, setCodeError] = useState('');
  const [codeSending, setCodeSending] = useState(false);
  const [codeHint, setCodeHint] = useState(CODE_HINT);
  const [resendLeft, setResendLeft] = useState(0);

  const authInputRef = useRef<HTMLInputElement>(null);
  const captchaInputRef = useRef<HTMLInputElement>(null);
  const codeRefs = useRef<Array<HTMLInputElement | null>>([]);
  const codeErrorTimer = useRef<number | null>(null);
  const modalWrapRef = useRef<HTMLDivElement>(null);

  const idValid = ID_RE.test(employeeId.trim()) && employeeId.trim().length <= ID_MAX_LENGTH
    && Number(employeeId.trim()) > 0;
  const codeValue = codeDigits.join('');
  const isMaxMode = mode === 'max-bind';

  const loadCaptcha = useCallback(async () => {
    if (captchaLoadingRef.current) return;
    captchaLoadingRef.current = true;
    setCaptchaLoading(true);
    setCaptcha(null);
    setCaptchaInput('');

    try {
      const { response, data } = await getJson<{ captchaId?: string; image?: string }>(ENDPOINTS.newCaptcha);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (!data?.captchaId || !data?.image) throw new Error('Некорректный ответ капчи');
      setCaptcha({ captchaId: data.captchaId, image: data.image });
    } catch (err) {
      console.error('Ошибка загрузки капчи:', err);
      setError('Не удалось загрузить капчу. Нажмите ↻');
    } finally {
      captchaLoadingRef.current = false;
      setCaptchaLoading(false);
    }
  }, []);

  useEffect(() => {
    if (mode !== 'fallback') return;
    const timer = window.setTimeout(() => {
      void loadCaptcha();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [mode, loadCaptcha]);

  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownLeft(value => (value <= 1 ? 0 : value - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownLeft]);

  useEffect(() => {
    if (resendLeft <= 0) return;
    const timer = window.setInterval(() => {
      setResendLeft(value => (value <= 1 ? 0 : value - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendLeft]);

  useEffect(() => {
    if (step === 'id') {
      authInputRef.current?.focus();
    }
  }, [step]);

  useEffect(() => {
    if (step === 'code') {
      codeRefs.current[0]?.focus();
    }
  }, [step]);

  // На iOS Safari клавиатура не меняет layout viewport, а уменьшает только visualViewport.
  // Передаём его размеры и смещение в CSS, чтобы контейнер формы оставался в видимой области
  // над клавиатурой. Если карточка не помещается в оставшуюся высоту, прокручиваем её
  // внутри этой области к активному полю (iOS сам может увести visualViewport вниз).
  useEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    const wrap = modalWrapRef.current;
    if (!viewport || !wrap) return;

    let rafId = 0;
    let settleTimer = 0;
    const focusTimers: number[] = [];

    const scrollFocusedIntoView = () => {
      const active = document.activeElement;
      if (!(active instanceof HTMLElement) || !wrap.contains(active)) return;

      // Клавиатура закрылась / карточка снова помещается — возвращаем к началу.
      if (wrap.scrollHeight <= wrap.clientHeight + 1) {
        wrap.scrollTop = 0;
        return;
      }

      const wrapRect = wrap.getBoundingClientRect();
      const fieldRect = active.getBoundingClientRect();
      const wrapStyle = window.getComputedStyle(wrap);
      // Верхний отступ учитывает safe-area (вырез/статус-бар), нижний — отступ от края.
      const topInset = Math.max(parseFloat(wrapStyle.paddingTop) || 0, 12);
      const bottomInset = Math.max(parseFloat(wrapStyle.paddingBottom) || 0, 12);

      if (fieldRect.bottom > wrapRect.bottom - bottomInset) {
        wrap.scrollTop += fieldRect.bottom - wrapRect.bottom + bottomInset;
      } else if (fieldRect.top < wrapRect.top + topInset) {
        wrap.scrollTop -= wrapRect.top + topInset - fieldRect.top;
      }
    };

    const scheduleScroll = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(scrollFocusedIntoView);
      window.clearTimeout(settleTimer);
      // iOS анимирует клавиатуру ~250–300 мс: проверяем позицию после её появления.
      settleTimer = window.setTimeout(scrollFocusedIntoView, 320);
    };

    const sync = () => {
      root.style.setProperty('--auth-vt', `${viewport.offsetTop}px`);
      root.style.setProperty('--auth-vl', `${viewport.offsetLeft}px`);
      root.style.setProperty('--auth-vw', `${viewport.width}px`);
      root.style.setProperty('--auth-vvh', `${viewport.height}px`);

      // В открытой клавиатуре нижний safe-area не нужен (он под клавиатурой),
      // а компактные отступы помогают карточке поместиться над ней.
      const keyboardOpen = window.innerHeight - viewport.height > 120;
      if (keyboardOpen) {
        root.dataset.authKeyboard = 'true';
      } else {
        delete root.dataset.authKeyboard;
      }

      scheduleScroll();
    };

    const handleFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement) || !wrap.contains(target)) return;
      scheduleScroll();
      focusTimers.push(
        window.setTimeout(scrollFocusedIntoView, 120),
        window.setTimeout(scrollFocusedIntoView, 380),
      );
    };

    const handleFocusOut = () => {
      scheduleScroll();
    };

    const handleOrientationChange = () => {
      window.setTimeout(sync, 150);
    };

    const resizeObserver = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(scheduleScroll)
      : null;
    resizeObserver?.observe(wrap);
    if (wrap.firstElementChild instanceof HTMLElement) {
      resizeObserver?.observe(wrap.firstElementChild);
    }

    sync();
    viewport.addEventListener('resize', sync);
    viewport.addEventListener('scroll', sync);
    window.addEventListener('resize', sync);
    window.addEventListener('orientationchange', handleOrientationChange);
    wrap.addEventListener('focusin', handleFocusIn);
    wrap.addEventListener('focusout', handleFocusOut);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(settleTimer);
      focusTimers.forEach(timer => window.clearTimeout(timer));
      resizeObserver?.disconnect();
      viewport.removeEventListener('resize', sync);
      viewport.removeEventListener('scroll', sync);
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', handleOrientationChange);
      wrap.removeEventListener('focusin', handleFocusIn);
      wrap.removeEventListener('focusout', handleFocusOut);
      delete root.dataset.authKeyboard;
      root.style.removeProperty('--auth-vt');
      root.style.removeProperty('--auth-vl');
      root.style.removeProperty('--auth-vw');
      root.style.removeProperty('--auth-vvh');
    };
  }, []);

  useEffect(() => {
    return () => {
      if (codeErrorTimer.current) window.clearTimeout(codeErrorTimer.current);
    };
  }, []);

  const clearError = () => {
    setError('');
    setFieldError('');
  };

  const showError = (message: string, field = 'authInput') => {
    setError(message);
    setFieldError(field);
    if (field === 'captchaInput') {
      captchaInputRef.current?.focus();
    } else {
      authInputRef.current?.focus();
      authInputRef.current?.select();
    }
  };

  const openCodeStep = (resendSeconds = RESEND_SECONDS, hintText = CODE_HINT) => {
    setCodeDigits(Array(CODE_LENGTH).fill(''));
    setCodeError('');
    setCodeHint(hintText);
    setResendLeft(resendSeconds);
    setStep('code');
  };

  const requestMaxCode = async (id: string) => {
    const { response, data } = await postJson<ErrorResponse>(ENDPOINTS.maxRequestCode, {
      initData: getInitData(),
      employeeId: id,
    });

    if (!response.ok) {
      if (response.status === 429) {
        showError(data?.error || 'Слишком много попыток. Подождите', 'authInput');
        setCooldownLeft(RESEND_SECONDS);
        return;
      }

      if (response.status === 504) {
        setPendingId(id);
        openCodeStep(RESEND_SECONDS, CODE_TIMEOUT_HINT);
        return;
      }

      showError(data?.error || 'Ошибка проверки', data?.field || 'authInput');
      return;
    }

    setPendingId(id);
    openCodeStep();
  };

  const requestFallbackCode = async (id: string) => {
    if (!captcha) {
      showError('Подождите, капча загружается', 'captchaInput');
      return;
    }

    if (!captchaInput.trim()) {
      showError('Введите код с картинки', 'captchaInput');
      return;
    }

    const { response, data } = await postJson<ErrorResponse>(ENDPOINTS.requestCode, {
      employeeId: id,
      captchaId: captcha.captchaId,
      captchaCode: captchaInput.trim(),
    });

    if (!response.ok) {
      if (/код уже отправлен/i.test(data?.error || '')) {
        setPendingId(id);
        openCodeStep();
        return;
      }

      if (response.status === 429) {
        await loadCaptcha();
        showError(data?.error || 'Слишком много попыток. Подождите', 'authInput');
        setCooldownLeft(RESEND_SECONDS);
        return;
      }

      if (response.status === 504) {
        setPendingId(id);
        openCodeStep(RESEND_SECONDS, CODE_TIMEOUT_HINT);
        return;
      }

      await loadCaptcha();
      showError(data?.error || 'Ошибка проверки', data?.field || 'captchaInput');
      return;
    }

    setPendingId(id);
    openCodeStep();
  };

  const handleRequestCode = async () => {
    if (sending || cooldownLeft > 0) return;

    const id = employeeId.trim();
    const validationError = validEmployeeId(id);
    if (validationError) {
      showError(validationError, 'authInput');
      return;
    }

    if (!isMaxMode && !captchaVisible) {
      setCaptchaVisible(true);
      if (!captcha) loadCaptcha();
      // На тач-устройствах не открываем клавиатуру автоматически: капча должна
      // быть видна целиком, а клавиатура появится по тапу на поле ввода.
      if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
        window.setTimeout(() => captchaInputRef.current?.focus(), 0);
      }
      return;
    }

    setSending(true);
    clearError();

    try {
      if (isMaxMode) {
        await requestMaxCode(id);
      } else {
        await requestFallbackCode(id);
      }
    } catch (err) {
      console.error('Ошибка запроса кода:', err);
      showError('Нет связи с сервером', 'authInput');
    } finally {
      setSending(false);
    }
  };

  const setCodeDigit = (index: number, raw: string) => {
    const digit = raw.replace(/\D/g, '').slice(-1);
    setCodeError('');
    setCodeDigits(prev => {
      const next = [...prev];
      next[index] = digit;
      return next;
    });

    if (digit && index < CODE_LENGTH - 1) {
      codeRefs.current[index + 1]?.focus();
    }

    if (digit && index === CODE_LENGTH - 1) {
      codeRefs.current[index]?.blur();
    }
  };

  const handleCodeKeyDown = (index: number, event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace' && !codeDigits[index] && index > 0) {
      codeRefs.current[index - 1]?.focus();
    }
  };

  const handleCodePaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    const text = (event.clipboardData?.getData('text') || '')
      .replace(/\D/g, '')
      .slice(0, CODE_LENGTH);
    const next = Array(CODE_LENGTH).fill('');
    [...text].forEach((digit, index) => {
      next[index] = digit;
    });
    setCodeDigits(next);
    setCodeError('');
    codeRefs.current[Math.min(text.length, CODE_LENGTH - 1)]?.focus();
    if (text.length >= CODE_LENGTH) {
      codeRefs.current[CODE_LENGTH - 1]?.blur();
    }
  };

  const showCodeError = (message: string) => {
    setCodeError(message);
    if (codeErrorTimer.current) window.clearTimeout(codeErrorTimer.current);
    codeErrorTimer.current = window.setTimeout(() => setCodeError(''), 6000);
  };

  const handleVerifyCode = async () => {
    if (codeSending || codeValue.length < CODE_LENGTH) return;
    setCodeSending(true);
    setCodeError('');

    try {
      if (isMaxMode) {
        const { response, data } = await postJson<ErrorResponse & { employeeId?: string }>(
          ENDPOINTS.maxBind,
          { initData: getInitData(), employeeId: pendingId, code: codeValue }
        );

        if (!response.ok) {
          showCodeError(data?.error || 'Неверный код');
          return;
        }

        if (data.employeeId) {
          onAuthorized(data.employeeId, 'max');
        }
        return;
      }

      const { response, data } = await postJson<ErrorResponse & { employeeId?: string }>(
        ENDPOINTS.verifyCode,
        { employeeId: pendingId, code: codeValue }
      );

      if (!response.ok) {
        showCodeError(data?.error || 'Неверный код');
        return;
      }

      if (data.employeeId) {
        onAuthorized(data.employeeId, 'code');
      }
    } catch (err) {
      console.error('Ошибка проверки кода:', err);
      showCodeError('Нет связи с сервером');
    } finally {
      setCodeSending(false);
    }
  };

  const handleResend = async () => {
    if (resendLeft > 0 || !pendingId) return;

    if (isMaxMode) {
      setCodeSending(true);
      setCodeError('');
      try {
        const { response, data } = await postJson<ErrorResponse>(ENDPOINTS.maxRequestCode, {
          initData: getInitData(),
          employeeId: pendingId,
        });
        if (!response.ok) {
          showCodeError(data?.error || 'Не удалось отправить код');
          return;
        }
        setCodeDigits(Array(CODE_LENGTH).fill(''));
        setResendLeft(RESEND_SECONDS);
      } catch {
        showCodeError('Нет связи с сервером');
      } finally {
        setCodeSending(false);
      }
      return;
    }

    // Fallback: возвращаемся к шагу ID с капчей, как в legacy.
    setStep('id');
    setEmployeeId(pendingId);
    setCodeDigits(Array(CODE_LENGTH).fill(''));
    setCodeError('');
    setError('');
    setFieldError('');
    setCaptchaVisible(true);
    await loadCaptcha();
  };

  const hintText = (() => {
    if (isMaxMode) {
      if (cooldownLeft > 0) return `Повторите запрос через ${cooldownLeft} с`;
      return 'Введите ID сотрудника, чтобы привязать аккаунт MAX';
    }
    if (cooldownLeft > 0) return `Повторите запрос через ${cooldownLeft} с`;
    if (captchaVisible) return 'Сначала пройдите проверку CAPTCHA';
    return 'Введите ID, чтобы продолжить';
  })();

  const authButtonDisabled = sending || cooldownLeft > 0 || !idValid
    || (!isMaxMode && captchaVisible && (!captcha || captchaInput.trim().length === 0));

  if (step === 'code') {
    return (
      <div className="auth-screen">
        <div className="auth-modal-wrap" ref={modalWrapRef}>
          <div className="auth-modal">
            <h2>ПОДТВЕРЖДЕНИЕ</h2>
            <form
              className="auth-form"
              onSubmit={event => {
                event.preventDefault();
                handleVerifyCode();
              }}
              noValidate
            >
              <p className="auth-label auth-label-wrap">{codeHint}</p>

              <div className="code-boxes">
                {codeDigits.map((digit, index) => (
                  <input
                    key={index}
                    ref={el => {
                      codeRefs.current[index] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    autoComplete={index === 0 ? 'one-time-code' : 'off'}
                    value={digit}
                    className={codeError ? 'input-error' : undefined}
                    onChange={event => setCodeDigit(index, event.target.value)}
                    onKeyDown={event => handleCodeKeyDown(index, event)}
                    onPaste={handleCodePaste}
                  />
                ))}
              </div>

              <p className="auth-error" role="alert">{codeError}</p>

              <button type="submit" disabled={codeSending || codeValue.length < CODE_LENGTH}>
                {codeSending ? 'Проверяем...' : 'Подтвердить'}
              </button>

              <button
                type="button"
                className="code-resend"
                disabled={resendLeft > 0 || codeSending}
                onClick={handleResend}
              >
                Отправить ещё раз {resendLeft > 0 ? `(${resendLeft} с)` : ''}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-screen">
      <div className="auth-modal-wrap" ref={modalWrapRef}>
        <div className="auth-modal">
          <h2>{isMaxMode ? 'ПРИВЯЗКА АККАУНТА MAX' : 'ВХОД'}</h2>
          <form
            className="auth-form"
            onSubmit={event => {
              event.preventDefault();
              handleRequestCode();
            }}
            noValidate
          >
            <div className="auth-field">
              <label htmlFor="authInput" className="auth-field-label">ID</label>
              <input
                ref={authInputRef}
                type="text"
                id="authInput"
                placeholder="Введите свой ID"
                autoComplete="off"
                spellCheck={false}
                inputMode="numeric"
                value={employeeId}
                className={fieldError === 'authInput' ? 'input-error' : undefined}
                onChange={event => {
                  setEmployeeId(event.target.value);
                  clearError();
                }}
              />
            </div>

            {!isMaxMode && captchaVisible && (
              <div className="custom-captcha-box is-revealed">
                <div className="captcha-label-row">
                  <label htmlFor="captchaInput" className="auth-field-label">Проверка CAPTCHA</label>
                </div>
                <div className="custom-captcha-row">
                  {captcha ? (
                    <img
                      id="captchaImage"
                      className="custom-captcha-img"
                      src={captcha.image}
                      alt="Код с картинки"
                    />
                  ) : (
                    <div className="custom-captcha-img" aria-label="Загрузка капчи" />
                  )}
                  <button
                    type="button"
                    className="custom-captcha-refresh"
                    title="Обновить капчу"
                    aria-label="Обновить капчу"
                    disabled={captchaLoading}
                    onClick={() => {
                      clearError();
                      loadCaptcha();
                    }}
                  >
                    ↻
                  </button>
                </div>
                <input
                  ref={captchaInputRef}
                  type="text"
                  id="captchaInput"
                  placeholder="Введите буквы с картинки"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={8}
                  value={captchaInput}
                  className={fieldError === 'captchaInput' ? 'input-error' : undefined}
                  onChange={event => {
                    // Регистр не важен: значение всегда приводим к нижнему.
                    setCaptchaInput(event.target.value.toLowerCase());
                    clearError();
                  }}
                />
              </div>
            )}

            <p className="auth-error" role="alert">{error}</p>

            <button type="submit" disabled={authButtonDisabled}>
              {sending ? 'Отправляем...' : AUTH_BUTTON_TEXT}
            </button>

            <p className="auth-hint">{hintText}</p>
          </form>
        </div>
      </div>
    </div>
  );
}
