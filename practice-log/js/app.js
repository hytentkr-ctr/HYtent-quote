import { S } from './strings.js';
import { meta } from './db.js';
import { esc, modal, $$ } from './ui.js';
import { revokeAll, cancelActive } from './recorder.js';
import { renderStart } from './start.js';
import { renderEnd } from './end.js';
import { renderHistory } from './history.js';
import { renderDay } from './day.js';
import { renderSettings } from './settings.js';

const routes = { start: renderStart, end: renderEnd, history: renderHistory, day: renderDay, settings: renderSettings };
const root = document.getElementById('view');

async function render() {
  window.dispatchEvent(new Event('app:stop-media'));
  cancelActive();
  revokeAll();
  const [name, arg] = (location.hash.slice(1) || 'start').split('/');
  const view = routes[name] ? name : 'start';
  const tab = view === 'day' ? 'history' : view;
  $$('.tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === tab));
  try {
    await routes[view](root, arg);
  } catch (e) {
    console.error(e);
    root.innerHTML = `<p class="err">화면을 여는 중 문제가 생겼어.<br>${esc(e && e.message)}</p>`;
  }
}

window.addEventListener('hashchange', render);

(async () => {
  await render();
  if (!(await meta.get('introSeen'))) {
    await modal({ body: esc(S.intro), buttons: [{ label: '알겠어', value: true }] });
    await meta.set('introSeen', true);
  }
  try { if (navigator.storage?.persist) await navigator.storage.persist(); } catch {}
})();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
