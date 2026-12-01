// 화면 3: 기록
import { allSessions, hasContent, db } from './db.js';
import { $, esc, dayKey, ymd, fmtDay, fmtDur, toast } from './ui.js';
import { recURL } from './recorder.js';

let monthOffset = 0;

export async function renderHistory(root) {
  const sessions = (await allSessions()).filter(hasContent);
  const byDate = new Map(sessions.map((s) => [s.date, s]));
  const recs = (await db.all('recordings')).sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);
  const recDates = new Set(recs.map((r) => r.date));
  const days = new Set([...byDate.keys(), ...recDates]);
  const n = days.size;

  root.innerHTML = `
    <div class="kicker">기록</div>
    <div class="card"><h3>100일 중</h3><div class="counter">${n}/100</div>
      <div class="bar"><i style="width:${Math.min(100, n)}%"></i></div></div>
    <div class="card" id="cal"></div>
    <h2>긴장도 (연습 시작 때)</h2>
    <div class="card">${chart(sessions, (s) => s.start?.tension, 1, 10, '')}</div>
    <h2>우선순위에 쓴 시간</h2>
    <div class="card">${chart(sessions, (s) => s.end?.priorityPct, 0, 100, '%')}</div>
    <h2>녹음 이어 듣기</h2>
    <p class="muted">두 개를 고르면 순서대로 이어서 들려줘.</p>
    <div class="card" id="pair"></div>
    <div class="card" id="recs"></div>`;

  drawCal($('#cal', root), days);
  drawRecs(root, recs);
}

function drawCal(box, days) {
  const now = new Date(dayKey().replace(/-/g, '/'));
  const first = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  const y = first.getFullYear(), m = first.getMonth();
  const lastDay = new Date(y, m + 1, 0).getDate();
  const today = dayKey();
  let cells = '일월화수목금토'.split('').map((w) => `<div class="wd">${w}</div>`).join('');
  for (let i = 0; i < first.getDay(); i++) cells += '<div></div>';
  for (let d = 1; d <= lastDay; d++) {
    const key = ymd(new Date(y, m, d));
    const has = days.has(key);
    const cls = `d${has ? ' has' : ''}${key === today ? ' today' : ''}`;
    cells += has
      ? `<a class="${cls}" href="#day/${key}" aria-label="${fmtDay(key)} 기록">${d}</a>`
      : `<div class="${cls}">${d}</div>`;
  }
  box.innerHTML = `<div class="cal-head">
      <button class="btn ghost small" id="prevM" aria-label="이전 달">‹</button>
      <b>${y}년 ${m + 1}월</b>
      <button class="btn ghost small" id="nextM" aria-label="다음 달" ${monthOffset >= 0 ? 'disabled' : ''}>›</button>
    </div><div class="cal" style="margin-top:10px">${cells}</div>`;
  $('#prevM', box).addEventListener('click', () => { monthOffset--; drawCal(box, days); });
  $('#nextM', box).addEventListener('click', () => { if (monthOffset < 0) { monthOffset++; drawCal(box, days); } });
}

function chart(sessions, pick, min, max, unit) {
  const pts = sessions.map((s) => ({ d: s.date, v: pick(s) })).filter((p) => typeof p.v === 'number').slice(-30);
  if (pts.length < 2) return `<p class="muted">기록이 2개 이상 쌓이면 선이 보여.${pts.length ? ` (지금 ${pts[0].v}${unit})` : ''}</p>`;
  const W = 320, H = 160, L = 30, R = 10, T = 12, B = 26;
  const x = (i) => L + (i * (W - L - R)) / (pts.length - 1);
  const y = (v) => T + ((max - v) * (H - T - B)) / (max - min);
  const line = pts.map((p, i) => `${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const mid = Math.round((min + max) / 2);
  const grid = [min, mid, max].map((g) => `<line x1="${L}" x2="${W - R}" y1="${y(g)}" y2="${y(g)}" stroke="currentColor" stroke-opacity=".15"/>
      <text x="${L - 6}" y="${y(g) + 4}" text-anchor="end">${g}</text>`).join('');
  const short = (d) => d.slice(5).replace('-', '/');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="최근 ${pts.length}개 기록">
    ${grid}
    <polyline points="${line}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round"/>
    ${pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.v)}" r="3.5" fill="var(--accent)"><title>${short(p.d)} ${p.v}${unit}</title></circle>`).join('')}
    <text x="${L}" y="${H - 6}">${short(pts[0].d)}</text>
    <text x="${W - R}" y="${H - 6}" text-anchor="end">${short(pts[pts.length - 1].d)}</text>
  </svg>`;
}

function drawRecs(root, recs) {
  const box = $('#recs', root), pairBox = $('#pair', root);
  if (!recs.length) {
    pairBox.innerHTML = '<p class="muted">아직 녹음이 없어.</p>';
    box.remove();
    return;
  }
  const label = new Map();
  let lastDate = '', k = 0;
  recs.forEach((r) => { k = r.date === lastDate ? k + 1 : 1; lastDate = r.date; label.set(r.id, `${fmtDay(r.date)} · 녹음 ${k}`); });

  let picked = [];
  let html = '', cur = '';
  recs.forEach((r) => {
    if (r.date !== cur) { cur = r.date; html += `<h3 style="margin-top:12px"><a href="#day/${r.date}">${fmtDay(r.date)}</a></h3>`; }
    html += `<label class="pick recitem"><input type="checkbox" data-id="${esc(r.id)}"> ${esc(label.get(r.id).split(' · ')[1])} · ${fmtDur(r.dur)}</label>`;
  });
  box.innerHTML = html;

  const drawPair = () => {
    const names = picked.map((id) => esc(label.get(id)));
    pairBox.innerHTML = `<p>1) ${names[0] || '—'}<br>2) ${names[1] || '—'}</p>
      <button class="btn block" id="playPair" ${picked.length === 2 ? '' : 'disabled'}>이어 듣기</button>
      <p class="muted" id="nowPlaying"></p>
      <audio id="pairAudio" controls preload="none"></audio>`;
    $('#playPair', pairBox).addEventListener('click', playPair);
  };
  const playPair = () => {
    const audio = $('#pairAudio', pairBox), now = $('#nowPlaying', pairBox);
    const list = picked.map((id) => recs.find((r) => r.id === id));
    let i = 0;
    const play = () => {
      const r = list[i];
      now.textContent = `지금: ${label.get(r.id)}`;
      audio.src = recURL(r);
      audio.play().catch(() => toast('재생 버튼을 한 번 더 눌러 줘'));
    };
    audio.onended = () => { i++; if (i < list.length) play(); else now.textContent = '끝'; };
    play();
  };
  box.querySelectorAll('input[type=checkbox]').forEach((c) => c.addEventListener('change', () => {
    if (c.checked) {
      picked.push(c.dataset.id);
      if (picked.length > 2) {
        const drop = picked.shift();
        box.querySelector(`[data-id="${CSS.escape(drop)}"]`).checked = false;
      }
    } else picked = picked.filter((id) => id !== c.dataset.id);
    drawPair();
  }));
  drawPair();
}
