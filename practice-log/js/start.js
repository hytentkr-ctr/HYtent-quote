// 화면 1: 연습 시작
import { S } from './strings.js';
import { getSession, patchSession, previousTomorrow, db } from './db.js';
import { $, esc, dayKey, fmtDay, sliderHTML, bindSlider, sheet, uid, toast, summaryCard } from './ui.js';

export async function renderStart(root) {
  const date = dayKey();
  let s = await getSession(date);
  const prev = await previousTomorrow(date);
  let step = s.start.done ? 3 : (s.start.step ?? 0);
  const save = async (patch) => { s = await patchSession(date, 'start', patch); };

  async function go(n) {
    step = n;
    await save(n === 3 ? { step: n, done: true, at: s.start.at || Date.now() } : { step: n });
    draw();
    window.scrollTo(0, 0);
  }

  const stayBar = `<div class="stay"><p>${esc(S.stayHint)}</p><button class="btn small" id="memoBtn">메모</button></div>`;

  function draw() {
    const st = s.start;
    const kicker = `<div class="kicker">연습 시작 · ${fmtDay(date)}</div>`;
    let html = '';
    if (step === 0) {
      html = `${kicker}<h1>지금 몸이랑 마음은 어때?</h1>
        ${sliderHTML('body', '몸 컨디션', st.body ?? 5, '무거움', '가뿐함')}
        ${sliderHTML('tension', '긴장도', st.tension ?? 5, '편안', '많이 긴장')}
        <div class="actions"><button class="btn" id="next">${S.next}</button></div>`;
    } else if (step === 1) {
      html = `${kicker}<h1>오늘 연습의 우선순위 1가지는?</h1>
        ${prev && !st.priority ? `<div class="note">어제 적은 내일 우선순위<br><b>${esc(prev.end.tomorrow)}</b><br>
          <button class="btn ghost small" id="usePrev" style="margin-top:8px">이걸로 쓰기</button></div>` : ''}
        <div class="field"><input type="text" id="priority" enterkeyhint="next" autocomplete="off" value="${esc(st.priority || '')}"></div>
        <div class="actions"><button class="btn ghost back" id="back">${S.back}</button><button class="btn" id="next">${S.next}</button></div>`;
    } else if (step === 2) {
      html = `${kicker}<h1>왜 이걸 골랐어?</h1>
        <div class="card"><h3>오늘 우선순위</h3><p>${esc(st.priority || '—')}</p></div>
        <div class="field"><input type="text" id="why" enterkeyhint="done" autocomplete="off" placeholder="한 줄로" value="${esc(st.why || '')}"></div>
        <div class="actions"><button class="btn ghost back" id="back">${S.back}</button><button class="btn" id="next">연습 시작</button></div>`;
    } else {
      html = `${kicker}<h1>${s.end.done ? '오늘 회고까지 적었어' : '연습 중'}</h1>
        <div class="card"><h3>오늘 우선순위</h3><p>${esc(st.priority || '—')}</p></div>
        <div class="card"><h3>고른 이유</h3><p>${esc(st.why || '—')}</p></div>
        <div class="card"><h3>시작할 때</h3><p>몸 컨디션 ${st.body ?? '—'} · 긴장도 ${st.tension ?? '—'}</p></div>
        <h2>메모</h2><div class="card" id="memos"></div>
        ${s.end.done
          ? `${summaryCard(s)}<a class="btn block" href="#day/${date}">오늘 기록 보기</a>`
          : `<a class="btn block" href="#end">연습 끝 → 회고하기</a>`}
        <p><button class="linkbtn" id="edit">시작 내용 고치기</button></p>`;
    }
    root.innerHTML = html + stayBar;
    bind();
  }

  async function drawMemos() {
    const box = $('#memos', root);
    if (!box) return;
    const list = (await db.byDate('memos', date)).sort((a, b) => a.at - b.at);
    box.innerHTML = list.length
      ? `<ul class="memos">${list.map((m) => `<li><span>${esc(m.text)}</span><button class="btn ghost small" data-del="${esc(m.id)}">지우기</button></li>`).join('')}</ul>`
      : '<p class="muted">아직 없음</p>';
    box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      await db.del('memos', b.dataset.del);
      drawMemos();
    }));
  }

  function bind() {
    $('#memoBtn', root).addEventListener('click', async () => {
      const text = await sheet({ title: '떠오른 것', placeholder: '짧게 적고 연습으로 돌아가기' });
      if (!text) return;
      await db.put('memos', { id: uid(), date, text, at: Date.now() });
      toast('적어 뒀어');
      drawMemos();
    });
    const next = $('#next', root), back = $('#back', root);
    back && back.addEventListener('click', () => go(step - 1));
    if (step === 0) {
      bindSlider(root, 'body', (v) => save({ body: v }));
      bindSlider(root, 'tension', (v) => save({ tension: v }));
      next.addEventListener('click', async () => {
        await save({ body: +$('#body', root).value, tension: +$('#tension', root).value });
        go(1);
      });
    }
    if (step === 1 || step === 2) {
      const key = step === 1 ? 'priority' : 'why';
      const input = $('#' + key, root);
      input.addEventListener('input', () => save({ [key]: input.value }));
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); next.click(); } });
      const usePrev = $('#usePrev', root);
      usePrev && usePrev.addEventListener('click', async () => {
        input.value = prev.end.tomorrow;
        await save({ priority: input.value });
        usePrev.closest('.note').remove();
      });
      next.addEventListener('click', async () => {
        await save({ [key]: input.value.trim() });
        go(step + 1);
      });
    }
    if (step === 3) {
      drawMemos();
      $('#edit', root).addEventListener('click', () => go(0));
    }
  }

  draw();
}
