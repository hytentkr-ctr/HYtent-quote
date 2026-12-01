// 날짜별 상세: 3줄 요약 + 입력 내용 전체
import { getSession, db } from './db.js';
import { $, esc, fmtDay, summaryCard, dayKey } from './ui.js';
import { renderRecList } from './recorder.js';

export async function renderDay(root, date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) { location.hash = '#history'; return; }
  const s = await getSession(date);
  const st = s.start, e = s.end;
  const memos = (await db.byDate('memos', date)).sort((a, b) => a.at - b.at);
  const row = (label, v) => `<div class="card"><h3>${label}</h3><p>${v === undefined || v === null || v === '' ? '—' : esc(v)}</p></div>`;
  root.innerHTML = `
    <div class="kicker"><a href="#history">‹ 기록</a></div>
    <h1>${fmtDay(date)}</h1>
    ${summaryCard(s)}
    ${date === dayKey() ? `<a class="btn ghost block" href="#end">오늘 회고 이어 쓰기</a>` : ''}
    <h2>연습 시작</h2>
    ${row('몸 컨디션 / 긴장도', st.body !== undefined ? `${st.body} / ${st.tension ?? '—'}` : '')}
    ${row('오늘 우선순위', st.priority)}
    ${row('고른 이유', st.why)}
    <h2>메모</h2>
    <div class="card">${memos.length ? `<ul class="memos">${memos.map((m) => `<li>${esc(m.text)}</li>`).join('')}</ul>` : '<p class="muted">없음</p>'}</div>
    <h2>연습 끝</h2>
    ${row('몸 에너지 / 마음 상태', e.energy !== undefined ? `${e.energy} / ${e.mind ?? '—'}` : '')}
    ${row('연습 전 대비', e.compare)}
    ${row('오늘 연습한 것', e.did)}
    ${row('우선순위에 쓴 시간', e.priorityPct !== undefined ? `${e.priorityPct}%` : '')}
    ${row('괜찮았던 것', e.good)}
    ${row('고칠 것', e.fix)}
    ${e.lesson ? `<h2>레슨 피드백</h2>${row('들은 말', e.heard)}${row('고칠 점', e.toFix)}${row('다음 연습에서 할 것', e.nextDo)}` : ''}
    ${row('내일 우선순위', e.tomorrow)}
    <h2>녹음</h2>
    <div class="card" id="recs"></div>`;
  renderRecList($('#recs', root), date);
}
