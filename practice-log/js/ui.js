import { S } from './strings.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// 하루의 경계는 새벽 4시. 자정 넘어 연습해도 같은 날 기록으로 남는다.
export function dayKey(d = new Date()) {
  const t = new Date(d.getTime() - 4 * 3600e3);
  return ymd(t);
}
export function ymd(t) {
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
}
export function fmtDay(key) {
  const [y, m, d] = key.split('-').map(Number);
  const w = '일월화수목금토'[new Date(y, m - 1, d).getDay()];
  return `${m}월 ${d}일 (${w})`;
}
export function fmtDur(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

export function sliderHTML(id, label, val, lo, hi, { min = 1, max = 10, step = 1, unit = '' } = {}) {
  return `<div class="field">
    <label for="${id}" class="q">${esc(label)}</label>
    <div class="slider-val"><span id="${id}-v">${val}</span>${unit}</div>
    <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}">
    <div class="ends"><span>${min} ${esc(lo)}</span><span>${esc(hi)} ${max}</span></div>
  </div>`;
}
export function bindSlider(root, id, onChange) {
  const i = $('#' + id, root), v = $('#' + id + '-v', root);
  i.addEventListener('input', () => { v.textContent = i.value; onChange(+i.value); });
}

export function dots(n, on) {
  return `<div class="dots" aria-label="${on}/${n}">${Array.from({ length: n }, (_, i) => `<span class="${i < on ? 'on' : ''}"></span>`).join('')}</div>`;
}

export function modal({ title = '', body = '', buttons = [{ label: '확인', value: true }] }) {
  return new Promise((resolve) => {
    const w = document.createElement('div');
    w.className = 'modal-wrap';
    w.innerHTML = `<div class="modal" role="dialog" aria-modal="true">
      ${title ? `<h2>${esc(title)}</h2>` : ''}
      <div class="modal-body">${body}</div>
      <div class="modal-actions">${buttons.map((b, i) => `<button class="btn ${b.cls || ''}" data-i="${i}">${esc(b.label)}</button>`).join('')}</div>
    </div>`;
    document.body.appendChild(w);
    w.addEventListener('click', (e) => {
      const b = e.target.closest('[data-i]');
      if (!b) return;
      w.remove();
      resolve(buttons[+b.dataset.i].value);
    });
  });
}

export function sheet({ title, placeholder = '', okLabel = '적어 두기' }) {
  return new Promise((resolve) => {
    const w = document.createElement('div');
    w.className = 'modal-wrap';
    w.innerHTML = `<div class="modal" role="dialog" aria-modal="true">
      <h2>${esc(title)}</h2>
      <textarea id="sheet-t" rows="3" placeholder="${esc(placeholder)}"></textarea>
      <div class="modal-actions">
        <button class="btn ghost" data-v="0">닫기</button>
        <button class="btn" data-v="1">${esc(okLabel)}</button>
      </div></div>`;
    document.body.appendChild(w);
    const t = $('#sheet-t', w);
    setTimeout(() => t.focus(), 50);
    w.addEventListener('click', (e) => {
      const b = e.target.closest('[data-v]');
      if (!b) return;
      const val = t.value.trim();
      w.remove();
      resolve(b.dataset.v === '1' && val ? val : null);
    });
  });
}

export function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2200);
}

// "힘들 때": 회고를 멈추고 문구만 보여준다.
export function showHard() {
  window.dispatchEvent(new Event('app:stop-media'));
  const w = document.createElement('div');
  w.className = 'hard';
  w.setAttribute('role', 'dialog');
  w.innerHTML = `<p>${esc(S.hardMsg)}</p><button class="btn ghost">닫기</button>`;
  document.body.appendChild(w);
  $('button', w).addEventListener('click', () => {
    w.remove();
    location.hash = '#history';
  });
}

// 3줄 요약: 아이가 쓴 말을 그대로 옮긴다.
export function summaryCard(s) {
  const st = s.start || {}, e = s.end || {};
  const dash = '—';
  let ear;
  if (e.good || e.fix) {
    ear = `괜찮았던 것: ${esc(e.good || dash)}\n고칠 것: ${esc(e.fix || dash)}`;
  } else if (e.skippedRec) {
    ear = '녹음 안 함';
  } else {
    ear = dash;
  }
  return `<div class="card summary">
    <div class="row"><div class="label">오늘 우선순위</div><div class="text">${esc(st.priority || dash)}</div></div>
    <div class="row"><div class="label">내 귀로 들은 것</div><div class="text">${ear}</div></div>
    <div class="row"><div class="label">내일 우선순위</div><div class="text">${esc(e.tomorrow || dash)}</div></div>
  </div>`;
}
