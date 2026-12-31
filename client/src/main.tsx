import { createRoot } from 'react-dom/client';
import { audio } from './game/Audio';
import { App } from './ui/App';
import './ui/style.css';
audio.listen();
createRoot(document.getElementById('root')!).render(<App />);
