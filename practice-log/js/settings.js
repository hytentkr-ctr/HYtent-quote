// 화면 4: 설정
import { db, STORES } from './db.js';
import { $, esc, modal, toast, showHard, dayKey } from './ui.js';
import { makeZip, readZip } from './zip.js';
import { extFor, revokeAll } from './recorder.js';

export async function renderSettings(root) {
  const recs = await db.all('recordings');
  const sessions = await db.all('sessions');
  const bytes = recs.reduce((a, r) => a + (r.size || 0), 0);
  let persisted = null;
  try { persisted = await navigator.storage?.persisted?.(); } catch {}

  root.innerHTML = `
    <div class="kicker">설정</div>
    <h1>설정</h1>
    <div class="card"><h3>이 폰에 저장된 것</h3>
      <p>기록 ${sessions.length}일 · 녹음 ${recs.length}개 (${(bytes / 1048576).toFixed(1)}MB)</p>
      ${persisted === false ? '<p class="muted" style="margin-top:6px">브라우저가 공간이 부족하면 지울 수도 있는 상태야. 가끔 백업해 둬.</p>' : ''}
    </div>

    <h2>백업</h2>
    <p class="muted">폰을 바꾸거나 앱을 지우기 전에 백업 파일을 만들어 둬. 기록과 녹음이 zip 하나에 들어가.</p>
    <button class="btn block" id="export">백업 파일 만들기</button>
    <div style="height:10px"></div>
    <label class="btn ghost block" for="importFile">백업 파일 가져오기</label>
    <input type="file" id="importFile" accept=".zip,application/zip" hidden>

    <h2>힘들 때</h2>
    <button class="btn ghost block" id="hard">힘들 때</button>

    <h2>전체 삭제</h2>
    <p class="muted">이 폰에 있는 기록과 녹음을 모두 지워. 되돌릴 수 없어.</p>
    <button class="btn warn block" id="wipe">전체 삭제</button>
    <p class="muted" style="margin-top:28px">외부 전송, 로그인, 분석 도구 없음.</p>`;

  $('#hard', root).addEventListener('click', showHard);
  $('#export', root).addEventListener('click', exportBackup);
  $('#importFile', root).addEventListener('change', async (ev) => {
    const f = ev.target.files[0];
    ev.target.value = '';
    if (f) await importBackup(f);
    renderSettings(root);
  });
  $('#wipe', root).addEventListener('click', async () => {
    const a = await modal({ title: '전체 삭제', body: '기록과 녹음을 모두 지울까?', buttons: [{ label: '그만두기', value: false, cls: 'ghost' }, { label: '지울래', value: true, cls: 'warn' }] });
    if (!a) return;
    const b = await modal({ title: '한 번 더 확인', body: '정말 지울까? 백업 파일이 없으면 되돌릴 수 없어.', buttons: [{ label: '그만두기', value: false, cls: 'ghost' }, { label: '모두 지우기', value: true, cls: 'warn' }] });
    if (!b) return;
    revokeAll();
    await db.clearAll();
    toast('모두 지웠어');
    renderSettings(root);
  });
}

async function exportBackup() {
  toast('백업 파일 만드는 중');
  const data = { app: 'practice-log', version: 1, exportedAt: new Date().toISOString() };
  for (const s of ['sessions', 'memos', 'meta']) data[s] = await db.all(s);
  const recs = await db.all('recordings');
  const files = [];
  data.recordings = recs.map((r) => {
    const file = `recordings/${r.id}.${extFor(r.type)}`;
    files.push({ name: file, data: new Uint8Array(r.buf) });
    const { buf, ...rest } = r;
    return { ...rest, file };
  });
  files.unshift({ name: 'data.json', data: new TextEncoder().encode(JSON.stringify(data, null, 1)) });
  const blob = makeZip(files);
  const name = `practice-log-backup-${dayKey()}.zip`;
  const file = new File([blob], name, { type: 'application/zip' });
  // 아이폰: 공유 시트 → "파일에 저장". 안 되면 일반 다운로드.
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}

async function importBackup(f) {
  let entries, data;
  try {
    entries = await readZip(await f.arrayBuffer());
    data = JSON.parse(new TextDecoder().decode(entries['data.json']));
    if (data.app !== 'practice-log') throw new Error('이 앱의 백업 파일이 아니야');
  } catch (e) {
    await modal({ title: '가져오지 못했어', body: esc(e.message || '파일을 읽을 수 없어') });
    return;
  }
  const ok = await modal({
    title: '백업 가져오기',
    body: `기록 ${data.sessions?.length || 0}일, 녹음 ${data.recordings?.length || 0}개가 있어.\n같은 날짜 기록은 백업 내용으로 바뀌어.`,
    buttons: [{ label: '그만두기', value: false, cls: 'ghost' }, { label: '가져오기', value: true }],
  });
  if (!ok) return;
  for (const s of data.sessions || []) await db.put('sessions', s);
  for (const m of data.memos || []) await db.put('memos', m);
  for (const m of data.meta || []) await db.put('meta', m);
  let missing = 0;
  for (const r of data.recordings || []) {
    const bin = entries[r.file];
    if (!bin) { missing++; continue; }
    const { file, ...rest } = r;
    await db.put('recordings', { ...rest, buf: bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength) });
  }
  toast(missing ? `가져왔어 (녹음 ${missing}개는 파일이 없어서 빠짐)` : '가져왔어');
}
