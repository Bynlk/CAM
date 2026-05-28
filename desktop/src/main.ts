import './styles/variables.css';
import './styles/theme.css';
import './styles/global.css';
import './styles/animations.css';
import './styles/icons.css';
import './styles/header.css';
import './styles/connection-banner.css';
import './styles/sidebar.css';
import './styles/agent-card.css';
import './styles/dashboard.css';
import './styles/monitor.css';
import './styles/message.css';
import './styles/toast.css';
import './styles/loading-skeleton.css';
import './styles/empty-state.css';
import './styles/settings.css';
import './styles/transitions.css';
import { initApp } from './components/app';
import { router } from './router';

document.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.key === '1') { router.navigate('dashboard'); }
  if (e.ctrlKey && e.key === '2') { router.navigate('monitor'); }
  if (e.ctrlKey && e.key === ',') { router.navigate('settings'); }
});

// Wait for Tauri IPC to be ready before initializing
async function waitForTauri(maxWait = 10000): Promise<boolean> {
  const start = Date.now();
  while (Date.now() - start < maxWait) {
    if ((window as any).__TAURI_INTERNALS__?.invoke) {
      return true;
    }
    await new Promise(r => setTimeout(r, 100));
  }
  return false;
}

waitForTauri().then(ready => {
  if (!ready) {
    document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:center;height:100vh;flex-direction:column;gap:16px;font-family:system-ui">
        <h1 style="color:#ef4444">CAM Desktop</h1>
        <p style="color:#999">Tauri runtime not available. Run with: npm run tauri dev</p>
      </div>
    `;
    return;
  }
  initApp();
});
