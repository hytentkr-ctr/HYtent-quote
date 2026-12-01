// 화면 2: 연습 끝 (5단계)
import { S } from './strings.js';
import { getSession, patchSession } from './db.js';
import { $, esc, dayKey, fmtDay, sliderHTML, bindSlider, dots, fmtDur, showHard, summaryCard, toast } from './ui.js';
import { canRecord, startRecording, saveRecording, renderRecList, recordingsFor, clearActive, cancelActive } from './recorder.js';

const STEP_OF = { state1: 1, state2: 1, dump1: 2, dump2: 2, rec: 3, ear: 3, lesson: 4, fb1: 4, fb2: 4, tomorrow: 5, summary: 5 };

export async function renderEnd(root) {
  const date = dayKey();
  let s = await getSession(date);
  let recs = await recordingsFor(date);
  const save = async (patch) => { s = await patchSession(date, 'end', patch); };

  const pageList = () => {
    const p = ['state1', 'state2', 'dump1', 'dump2', 'rec', 'ear', 'lesson'];
    if (s.end.lesson) p.push('fb1', 'fb2');
    p.push('tomorrow', 'summary');
    return p;
  };
  let page = s.end.done ? 'summary' : (s.end.page && pageList().includes(s.end.page) ? s.end.page : 'state1');

  async function go(name) {
    window.dispatchEvent(new Event('app:stop-media'));
    cancelActive();
    page = name;
    const patch = { page: name };
    if (name === 'summary') { patch.done = true; patch.at = s.end.at || Date.now(); }
    await save(patch);
    draw();
    window.scrollTo(0, 0);
  }
  const move = (d) => { const l = pageList(); go(l[Math.min(l.length - 1, Math.max(0, l.indexOf(page) + d))]); };

  function frame(title, body, actions) {
    const n = STEP_OF[page];
    const head = page === 'summary'
      ? `<div class="kicker">연습 끝 · ${fmtDay(date)}</div><h1>오늘 3줄</h1>`
      : `<div class="toprow"><div class="kicker">${esc(S.steps[n])}${n === 4 ? ' (선택)' : ''}</div><button class="linkbtn" id="hard">힘들 때</button></div>
         ${dots(5, n)}<h1>${title}</h1>`;
    return `${head}${body}<div class="actions">${actions}</div>`;
  }
  const nav = (nextLabel = S.next, nextId = 'next', disabled = false) =>
    `<button class="btn ghost back" id="back">${S.back}</button><button class="btn" id="${nextId}" ${disabled ? 'disabled' : ''}>${nextLabel}</button>`;
  const ta = (id, val, ph = '') => `<textarea id="${id}" placeholder="${esc(ph)}">${esc(val || '')}</textarea>`;
  const tx = (id, val, ph = '') => `<input type="text" id="${id}" autocomplete="off" placeholder="${esc(ph)}" value="${esc(val || '')}">`;

  function draw() {
    const e = s.end;
    let html = '';
    switch (page) {
      case 'state1':
        html = frame('지금 몸이랑 마음은?',
          sliderHTML('energy', '몸 에너지', e.energy ?? 5, '바닥', '가득') +
          sliderHTML('mind', '마음 상태', e.mind ?? 5, '어수선', '차분'),
          `<button class="btn" id="next">${S.next}</button>`);
        break;
      case 'state2':
        html = frame('연습 전이랑 비교하면?',
          `<div class="choices" role="group">${S.compare.map((c) => `<button class="choice" data-c="${c}" aria-pressed="${e.compare === c}">${c}</button>`).join('')}</div><div style="height:24px"></div>`,
          nav());
        break;
      case 'dump1':
        html = frame('오늘 연습한 거, 생각나는 대로 다 적어 봐',
          `<div class="field">${ta('did', e.did, '순서 상관없이')}</div>`, nav());
        break;
      case 'dump2':
        html = frame('우선순위에 쓴 시간은 어느 정도였어?',
          `<div class="card"><h3>오늘 우선순위</h3><p>${esc(s.start.priority || '—')}</p></div>` +
          sliderHTML('pct', '전체 연습 시간 중', e.priorityPct ?? 50, '', '', { min: 0, max: 100, step: 5, unit: '%' }),
          nav());
        break;
      case 'rec':
        html = frame('녹음해서 들어 보기', recBody(), nav(S.next, 'next', !recs.length) );
        break;
      case 'ear':
        html = (recs.length && !e.skippedRec)
          ? frame('들어 보니 어땠어?',
              `<div class="field"><label class="q" for="good">괜찮았던 것 1개</label>${tx('good', e.good)}</div>
               <div class="field"><label class="q" for="fix">고칠 것 1개</label>${tx('fix', e.fix)}</div>`, nav())
          : frame('오늘은 녹음 없이 넘어가', `<div class="note">${esc(S.skipHint)}</div>`, nav());
        break;
      case 'lesson':
        html = frame('오늘 레슨 있었어?',
          `<div class="choices">
            <button class="choice" data-l="1" aria-pressed="${e.lesson === true}">레슨 있었어</button>
            <button class="choice" data-l="0" aria-pressed="${e.lesson === false}">없었어</button>
          </div><div style="height:24px"></div>`, nav());
        break;
      case 'fb1':
        html = frame('들은 말을 정보로 바꿔 보기',
          `<div class="note">${esc(S.feedbackNote)}</div>
           <div class="field"><label class="q" for="heard">들은 말</label>${ta('heard', e.heard, '들은 그대로')}</div>
           <div class="field"><label class="q" for="toFix">고칠 점</label>${tx('toFix', e.toFix)}</div>`, nav());
        break;
      case 'fb2':
        html = frame('다음 연습에서 할 것',
          `<div class="note">${esc(S.feedbackNote)}</div>
           <div class="card"><h3>고칠 점</h3><p>${esc(e.toFix || '—')}</p></div>
           <div class="field">${tx('nextDo', e.nextDo)}</div>`, nav());
        break;
      case 'tomorrow':
        html = frame('내일 우선순위 1가지는?',
          `<div class="field">${tx('tomorrow', e.tomorrow)}</div>`, nav('3줄 보기'));
        break;
      case 'summary':
        html = frame('', summaryCard(s) + `<p class="muted">쓴 말 그대로 옮겼어.</p>`,
          `<button class="btn ghost back" id="back">고치기</button><a class="btn" href="#day/${date}">오늘 기록 전체</a>`);
        break;
    }
    root.innerHTML = html;
    bind();
  }

  function recBody() {
    if (!canRecord()) {
      return `<div class="note">이 기기·브라우저에서는 녹음 기능을 쓸 수 없어.</div>
        <button class="btn ghost block" id="skip">녹음 건너뛰기</button><div style="height:24px"></div>`;
    }
    return `<p class="muted">한 구간만 녹음해도 돼. 녹음은 이 폰에만 저장돼.</p>
      <button class="rec-big" id="recBtn" aria-label="녹음 시작">녹음</button>
      <div class="timer" id="timer">0:00</div>
      <div class="card" id="recList"></div>
      <button class="btn ghost block" id="skip">녹음 건너뛰기</button><div style="height:24px"></div>`;
  }

  function bindText(id, key) {
    const el = $('#' + id, root);
    if (!el) return;
    el.addEventListener('input', () => save({ [key]: el.value }));
  }

  function bind() {
    $('#hard', root)?.addEventListener('click', showHard);
    $('#back', root)?.addEventListener('click', () => move(-1));
    const next = $('#next', root);
    const goNext = () => move(1);

    if (page === 'state1') {
      bindSlider(root, 'energy', (v) => save({ energy: v }));
      bindSlider(root, 'mind', (v) => save({ mind: v }));
      next.addEventListener('click', async () => {
        await save({ energy: +$('#energy', root).value, mind: +$('#mind', root).value });
        goNext();
      });
      return;
    }
    if (page === 'state2') {
      root.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', async () => {
        await save({ compare: b.dataset.c });
        root.querySelectorAll('[data-c]').forEach((x) => x.setAttribute('aria-pressed', x === b));
      }));
    }
    if (page === 'dump2') {
      bindSlider(root, 'pct', (v) => save({ priorityPct: v }));
      next.addEventListener('click', async () => { await save({ priorityPct: +$('#pct', root).value }); goNext(); });
      return;
    }
    if (page === 'lesson') {
      root.querySelectorAll('[data-l]').forEach((b) => b.addEventListener('click', async () => {
        await save({ lesson: b.dataset.l === '1' });
        root.querySelectorAll('[data-l]').forEach((x) => x.setAttribute('aria-pressed', x === b));
      }));
    }
    if (page === 'rec') { bindRec(); return; }
    [['did', 'did'], ['good', 'good'], ['fix', 'fix'], ['heard', 'heard'], ['toFix', 'toFix'], ['nextDo', 'nextDo'], ['tomorrow', 'tomorrow']]
      .forEach(([id, key]) => bindText(id, key));
    $('#tomorrow', root)?.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); next.click(); } });
    if (page === 'summary') return;
    next && next.addEventListener('click', goNext);
  }

  function bindRec() {
    const next = $('#next', root);
    next.addEventListener('click', async () => { await save({ skippedRec: false }); move(1); });
    $('#skip', root).addEventListener('click', async () => { await save({ skippedRec: true }); move(1); });
    const listBox = $('#recList', root);
    if (!listBox) return;
    const refresh = async () => {
      recs = await renderRecList(listBox, date, { onChange: async () => { recs = await recordingsFor(date); next.disabled = !recs.length; } });
      next.disabled = !recs.length;
    };
    refresh();
    const btn = $('#recBtn', root), timer = $('#timer', root);
    let rec = null, tick = null;
    const stopUI = () => { clearInterval(tick); btn.classList.remove('on'); btn.textContent = '녹음'; btn.setAttribute('aria-label', '녹음 시작'); };
    window.addEventListener('app:stop-media', () => { if (rec) { rec.cancel(); rec = null; stopUI(); } }, { once: true });
    btn.addEventListener('click', async () => {
      if (!rec) {
        try {
          rec = await startRecording();
        } catch (err) {
          toast(err && err.name === 'NotAllowedError' ? '마이크 권한이 꺼져 있어' : '녹음을 시작할 수 없어');
          return;
        }
        btn.classList.add('on'); btn.textContent = '멈춤'; btn.setAttribute('aria-label', '녹음 멈춤');
        tick = setInterval(() => { timer.textContent = fmtDur((Date.now() - rec.t0) / 1000); }, 250);
      } else {
        const r = rec; rec = null;
        btn.disabled = true;
        const { blob, dur } = await r.stop();
        clearActive();
        stopUI(); btn.disabled = false;
        if (blob.size) { await saveRecording(date, blob, dur); await save({ skippedRec: false }); }
        else toast('녹음된 소리가 없어');
        refresh();
      }
    });
  }

  draw();
}
