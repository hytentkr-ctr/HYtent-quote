// 전체 화면 점검: node tools/e2e.cjs <스크린샷 폴더>
// 정적 서버를 직접 띄우고 크로미움(가짜 마이크)으로 각 화면을 돌린다.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..');
const OUT = process.argv[2] || '/tmp/shots';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
const results = [];
const check = (name, ok, info = '') => { results.push([ok ? 'OK ' : 'FAIL', name, info]); };

(async () => {
  await new Promise((r) => server.listen(8080, r));
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, acceptDownloads: true, locale: 'ko-KR' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const nx = async (sel = '#next') => { const h = await page.textContent('h1'); await page.click(sel); await page.waitForFunction((h) => document.querySelector('h1') && document.querySelector('h1').textContent !== h, h); };
  const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png`, fullPage: true });
  const URL = 'http://localhost:8080/';

  await page.goto(URL);
  await page.waitForSelector('.modal');
  check('첫 실행 안내', (await page.textContent('.modal')).includes('이 폰에만 저장돼'));
  await shot('00-intro');
  await page.click('.modal button');

  // 화면 1
  await page.waitForSelector('#body');
  await page.$eval('#body', (e) => { e.value = 4; e.dispatchEvent(new Event('input')); });
  await page.$eval('#tension', (e) => { e.value = 7; e.dispatchEvent(new Event('input')); });
  check('하단 안내 문구', (await page.textContent('.stay')).includes('메모만 하고 돌아오기'));
  await shot('01-start-sliders');
  await page.click('#next');
  await page.fill('#priority', '2악장 시프트 구간 음정');
  await shot('02-start-priority');
  await page.click('#next');
  await page.fill('#why', '레슨에서 계속 흔들렸어');
  await page.click('#next');
  await page.click('#memoBtn');
  await page.fill('#sheet-t', '활 털 갈 때 됐나');
  await shot('03-memo-sheet');
  await page.click('.modal [data-v="1"]');
  await page.waitForSelector('ul.memos li');
  check('메모 저장', (await page.textContent('#memos')).includes('활 털'));
  await shot('04-practicing');

  // 화면 2
  await page.click('a[href="#end"].btn');
  await page.waitForSelector('#energy');
  await page.waitForSelector('#energy');
  await shot('10-end-step1');
  await nx();
  await page.click('[data-c="기복 있음"]');
  await nx();
  await page.fill('#did', '스케일 3옥타브, 2악장 시프트 반복, 에튀드 조금');
  await nx();
  await page.$eval('#pct', (e) => { e.value = 60; e.dispatchEvent(new Event('input')); });
  await shot('11-end-step2-pct');
  await nx();
  await page.waitForSelector('#recBtn');
  check('녹음 전 다음 버튼 잠김', await page.$eval('#next', (b) => b.disabled));
  for (let i = 0; i < 2; i++) {
    await page.click('#recBtn');
    await page.waitForTimeout(2200);
    await shot(i ? '12b-recording' : '12-recording');
    await page.click('#recBtn');
    await page.waitForFunction((n) => document.querySelectorAll('#recList audio').length === n, i + 1, { timeout: 8000 });
  }
  const dur = await page.$eval('#recList audio', (a) => new Promise((r) => { if (a.readyState >= 1) r(a.duration); a.onloadedmetadata = () => r(a.duration); a.onerror = () => r(-1); setTimeout(() => r(-2), 4000); }));
  check('녹음 저장·재생 가능(크로미움)', dur !== -1 && dur !== -2, `duration=${dur}`);
  await shot('13-recorded');
  await nx();
  await page.fill('#good', '시프트 후 첫 음 소리');
  await page.fill('#fix', '도착 음 높음');
  await shot('14-ear');
  await nx();
  await page.click('[data-l="1"]');
  await nx();
  check('피드백 안내 문구', (await page.textContent('.note')).includes('너에 대한 평가가 아니야'));
  await page.fill('#heard', '왼손이 너무 급해');
  await page.fill('#toFix', '시프트 속도');
  await shot('15-feedback');
  await nx();
  await page.fill('#nextDo', '시프트만 느리게 5번');
  await nx();
  await page.fill('#tomorrow', '시프트 도착 음 듣기');
  await nx();
  await page.waitForSelector('.summary');
  const sum = await page.textContent('.summary');
  check('3줄 요약 원문 그대로', sum.includes('2악장 시프트 구간 음정') && sum.includes('시프트 후 첫 음 소리') && sum.includes('도착 음 높음') && sum.includes('시프트 도착 음 듣기'));
  await shot('16-summary');

  // 건너뛰기 경로 확인 (레슨 없음 체크 시 STEP4 숨김 포함)
  await page.evaluate(() => { location.hash = '#settings'; });
  await page.waitForSelector('#wipe');

  // 과거 기록 넣어서 그래프·이어 듣기·어제 우선순위 확인
  await page.evaluate(async () => {
    const { db } = await import('./js/db.js');
    const d = new Date();
    for (let k = 1; k <= 6; k++) {
      const t = new Date(d.getTime() - 4 * 3600e3 - k * 864e5);
      const key = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
      await db.put('sessions', { date: key, start: { body: 5, tension: 3 + (k % 5), priority: `과거 우선순위 ${k}`, done: true }, end: { priorityPct: 20 + k * 10, tomorrow: `내일할것 ${k}`, done: true, skippedRec: true } });
    }
  });

  // 화면 3
  await page.evaluate(() => { location.hash = '#history'; });
  await page.waitForSelector('.counter');
  check('100일 카운터', (await page.textContent('.counter')) === '7/100', await page.textContent('.counter'));
  check('그래프 2개', (await page.$$('svg.chart')).length === 2);
  check('달력 기록 표시', (await page.$$('.cal .d.has')).length >= 1, String((await page.$$('.cal .d.has')).length));
  const boxes = await page.$$('#recs input[type=checkbox]');
  await boxes[0].check(); await boxes[1].check();
  await page.click('#playPair');
  await page.waitForFunction(() => /녹음 2/.test(document.querySelector('#nowPlaying').textContent) || /끝/.test(document.querySelector('#nowPlaying').textContent), null, { timeout: 15000 }).then(() => check('두 녹음 이어 듣기', true), () => check('두 녹음 이어 듣기', false, document.title));
  await shot('20-history');
  await page.click('.cal a.d.has >> nth=-1');
  await page.waitForSelector('.summary');
  check('날짜 상세 보기', (await page.textContent('#view')).includes('왼손이 너무 급해'));
  await shot('21-day');

  // 껐다 켜기
  await page.reload();
  await page.waitForSelector('.summary');
  check('새로고침 후 기록 유지', (await page.textContent('#view')).includes('시프트 도착 음 듣기'));

  // 오프라인
  await page.goto(URL + '#start');
  await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 10000 }).catch(() => {});
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForSelector('#view .kicker', { timeout: 8000 }).then(() => check('오프라인 실행', true), () => check('오프라인 실행', false));
  await page.evaluate(() => { location.hash = '#history'; });
  await page.waitForSelector('.counter', { timeout: 5000 }).then(() => check('오프라인 기록 화면', true), () => check('오프라인 기록 화면', false));
  await ctx.setOffline(false);

  // 화면 4: 백업 → 전체 삭제 → 복원
  await page.evaluate(() => { location.hash = '#settings'; });
  await page.waitForSelector('#export');
  await shot('30-settings');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), page.click('#export')]);
  const zipPath = `${OUT}/backup.zip`;
  await dl.saveAs(zipPath);
  check('백업 zip 생성', fs.statSync(zipPath).size > 1000, `${fs.statSync(zipPath).size} bytes, ${dl.suggestedFilename()}`);
  await page.click('#wipe');
  await page.click('.modal [data-i="1"]');
  await page.click('.modal [data-i="1"]');
  await page.waitForTimeout(500);
  check('전체 삭제(두 번 확인)', (await page.textContent('#view')).includes('기록 0일'));
  await page.setInputFiles('#importFile', zipPath);
  await page.waitForSelector('.modal');
  await page.click('.modal [data-i="1"]');
  await page.waitForFunction(() => document.querySelector('#view').textContent.includes('기록 7일'), null, { timeout: 8000 }).then(() => check('백업 복원', true), () => check('백업 복원', false));
  await page.evaluate(() => { location.hash = '#history'; });
  await page.waitForSelector('#recs audio, #recs input');
  check('복원 후 녹음 2개', (await page.$$('#recs input[type=checkbox]')).length === 2);

  // 다른 기기 복원 시뮬레이션: 새 브라우저 프로필
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p2 = await ctx2.newPage();
  await p2.goto(URL + '#settings');
  await p2.click('.modal button');
  await p2.setInputFiles('#importFile', zipPath);
  await p2.click('.modal [data-i="1"]');
  await p2.waitForFunction(() => document.querySelector('#view').textContent.includes('녹음 2개'), null, { timeout: 8000 }).then(() => check('새 기기(빈 프로필)로 복원', true), () => check('새 기기(빈 프로필)로 복원', false));
  await p2.goto(URL + '#history');
  await p2.waitForSelector('#recs input');
  const b2 = await p2.$$('#recs input'); await b2[0].check();
  await p2.goto(URL + '#day/' + (await page.evaluate(async () => (await import('./js/ui.js')).dayKey())));
  const d2 = await p2.waitForSelector('#recs audio').then((a) => a.evaluate((a) => new Promise((r) => { if (a.readyState >= 1) r(a.duration); a.onloadedmetadata = () => r(a.duration); a.onerror = () => r(-1); setTimeout(() => r(-2), 4000); })));
  check('복원된 녹음 재생', d2 !== -1 && d2 !== -2, `duration=${d2}`);
  await ctx2.close();

  // 다음날 시작 화면: 어제 정한 내일 우선순위가 보이는지 (오늘 기록 지우고 확인)
  await page.evaluate(async () => { const { db } = await import('./js/db.js'); const { dayKey } = await import('./js/ui.js'); await db.del('sessions', dayKey()); location.hash = '#start'; });
  await page.reload();
  await page.waitForSelector('#body');
  await page.click('#next');
  await page.waitForSelector('#priority');
  check('어제 적은 내일 우선순위 표시', (await page.textContent('#view')).includes('내일할것 1'));
  await shot('05-start-prev');

  // 녹음 건너뛰기 경로
  await page.evaluate(() => { location.hash = '#end'; });
  await page.waitForSelector('#energy');
  for (let i = 0; i < 4; i++) await nx();
  await nx('#skip');
  check('녹음 건너뛰기 문구만 표시', (await page.textContent('.note')).trim() === '내일은 한 구간만 녹음해서 들어보기');
  await shot('17-skip');
  await nx();
  await page.click('[data-l="0"]');
  await nx();
  check('레슨 없으면 STEP4 입력 숨김', (await page.$('#tomorrow')) !== null);

  // 힘들 때
  await page.click('#hard');
  check('힘들 때 문구', (await page.textContent('.hard')).includes('믿을 수 있는 어른'));
  await shot('40-hard');
  await page.click('.hard button');

  check('콘솔 에러 없음', errors.length === 0, errors.join(' | '));
  await browser.close();
  server.close();
  for (const r of results) console.log(r.join('  '));
})().catch(async (e) => { console.error('SCRIPT ERROR', e); for (const r of results) console.log(r.join('  ')); process.exit(1); });
