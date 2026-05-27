import './styles/variables.css';
import './styles/theme.css';
import './styles/global.css';
import './styles/animations.css';
import { initApp } from './components/app';
import { router } from './router';

document.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.key === '1') { router.navigate('dashboard'); }
  if (e.ctrlKey && e.key === '2') { router.navigate('monitor'); }
  if (e.ctrlKey && e.key === ',') { router.navigate('settings'); }
});

initApp();
