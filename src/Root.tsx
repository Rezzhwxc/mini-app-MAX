import { useEffect, useState } from 'react';
import { MaxUI } from '@maxhub/max-ui';
import App from './App';

const DARK_SCHEME_QUERY = '(prefers-color-scheme: dark)';

export default function Root() {
  const [isDark, setIsDark] = useState(
    () => typeof window.matchMedia === 'function'
      && window.matchMedia(DARK_SCHEME_QUERY).matches
  );

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mediaQuery = window.matchMedia(DARK_SCHEME_QUERY);
    const handleChange = (event: MediaQueryListEvent) => setIsDark(event.matches);
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  return (
    <MaxUI platform="ios" colorScheme={isDark ? 'dark' : 'light'} className="max-ui-root">
      <App />
    </MaxUI>
  );
}
