import { createRoot } from 'react-dom/client';
import App from './App';
import OverlayApp from './OverlayApp';
import './styles.css';
import './overlay.css';

const isOverlay = window.location.pathname.startsWith('/overlay');
if (isOverlay) {
  document.documentElement.classList.add('overlay-mode');
  document.title = '迷乱奇境 · 局内叠加层';
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('未找到应用挂载节点 #root');
}

createRoot(rootElement).render(isOverlay ? <OverlayApp /> : <App />);
