import { createRoot } from 'react-dom/client';
import { StrictMode } from 'react';
import './styles/index.css';
import './styles/base.css';
import './styles/menu.css';
import './styles/basket.css';
import './styles/orders.css';
import Root from './Root.tsx';
import { applyTheme } from './theme';

applyTheme();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>
);
