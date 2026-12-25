import { createRoot } from 'react-dom/client';
import { StrictMode } from 'react';
import '@maxhub/max-ui/dist/styles.css';
import './styles/index.css';
import './styles/base.css';
import './styles/menu.css';
import './styles/basket.css';
import './styles/orders.css';
import Root from './Root.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>
);
