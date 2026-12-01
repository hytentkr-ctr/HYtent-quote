// 문구 원칙 검사: node tools/check-copy.mjs
import { readFileSync, readdirSync } from 'node:fs';
const banned = ['잘했', '잘 했', '대단', '완벽', '최고', '훌륭', '멋지', '멋져', '굿', '점수', '등급', '합격', '불합격', '친구들', '남들', '다른 사람', '평균보다', '보다 잘', '해야 해', '하세요', '하십시오', '파이팅', '화이팅', '축하'];
const files = ['index.html', ...readdirSync('js').map((f) => 'js/' + f)];
let bad = 0;
for (const f of files) {
  readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    if (line.trim().startsWith('//')) return;
    for (const w of banned) if (line.includes(w)) { console.log(`${f}:${i + 1}  "${w}"  ${line.trim().slice(0, 80)}`); bad++; }
    const emoji = line.match(/\p{Extended_Pictographic}/u);
    if (emoji && !f.endsWith('strings.js')) { console.log(`${f}:${i + 1}  이모지 ${emoji[0]}`); bad++; }
  });
}
console.log(bad ? `\n${bad}건 확인 필요` : '문구 검사 통과');
process.exit(bad ? 1 : 0);
