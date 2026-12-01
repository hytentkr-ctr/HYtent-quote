// 녹음: MediaRecorder. 아이폰 사파리는 audio/mp4, 크롬/안드로이드는 audio/webm.
// 녹음은 ArrayBuffer로 IndexedDB에 저장한다(구형 iOS의 Blob 저장 문제를 피하려고).
import { db } from './db.js';
import { esc, fmtDur, uid, modal } from './ui.js';

let urls = [];
let active = null;

export function canRecord() {
  return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
}

function pickType() {
  const list = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
  if (!MediaRecorder.isTypeSupported) return '';
  return list.find((t) => MediaRecorder.isTypeSupported(t)) || '';
}

export function extFor(type = '') {
  if (type.includes('mp4') || type.includes('aac') || type.includes('m4a')) return 'm4a';
  if (type.includes('ogg')) return 'ogg';
  if (type.includes('webm')) return 'webm';
  return 'bin';
}

export async function startRecording() {
  const stream = await navigator.mediaDevices.getUserMedia({
    // 악기 소리가 깎이지 않도록 통화용 보정 끄기(기기가 무시할 수도 있음)
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  const type = pickType();
  const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  const chunks = [];
  const t0 = Date.now();
  mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  const done = new Promise((resolve) => {
    mr.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      resolve({ blob: new Blob(chunks, { type: mr.mimeType || type || 'audio/mp4' }), dur: (Date.now() - t0) / 1000 });
    };
  });
  mr.start(); // timeslice 없이: 사파리 mp4 조각 문제 방지
  active = {
    t0,
    stop: () => { if (mr.state !== 'inactive') mr.stop(); return done; },
    cancel: () => { if (mr.state !== 'inactive') mr.stop(); stream.getTracks().forEach((t) => t.stop()); },
  };
  return active;
}

export function cancelActive() {
  if (active) { try { active.cancel(); } catch {} active = null; }
}
export function clearActive() { active = null; }

export async function saveRecording(date, blob, dur) {
  const buf = await blob.arrayBuffer();
  const rec = { id: uid(), date, type: blob.type, dur, size: buf.byteLength, createdAt: Date.now(), buf };
  await db.put('recordings', rec);
  return rec;
}

export function recURL(rec) {
  const u = URL.createObjectURL(new Blob([rec.buf], { type: rec.type }));
  urls.push(u);
  return u;
}

export function revokeAll() {
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls = [];
}

export async function recordingsFor(date) {
  return (await db.byDate('recordings', date)).sort((a, b) => a.createdAt - b.createdAt);
}

// 날짜별 녹음 목록을 그린다. onChange는 삭제 뒤 호출.
export async function renderRecList(box, date, { deletable = true, onChange } = {}) {
  const list = await recordingsFor(date);
  if (!list.length) { box.innerHTML = '<p class="muted">녹음 없음</p>'; return list; }
  box.innerHTML = list.map((r, i) => `<div class="recitem">
      <div class="top"><b>녹음 ${i + 1} · ${fmtDur(r.dur)}</b>
      ${deletable ? `<button class="btn ghost small" data-del="${esc(r.id)}">지우기</button>` : ''}</div>
      <audio controls preload="metadata" src="${recURL(r)}"></audio>
    </div>`).join('');
  box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
    const ok = await modal({ body: '이 녹음을 지울까?', buttons: [{ label: '그대로 두기', value: false, cls: 'ghost' }, { label: '지우기', value: true, cls: 'warn' }] });
    if (!ok) return;
    await db.del('recordings', b.dataset.del);
    await renderRecList(box, date, { deletable, onChange });
    onChange && onChange();
  }));
  return list;
}
