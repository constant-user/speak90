const fs = require('fs');
['app.js','data.js','units.js'].forEach(f => {
  try{ new Function(fs.readFileSync(f,'utf8')); console.log('OK syntax', f); }
  catch(e){ console.log('FAIL', f, e.message); process.exitCode = 1; }
});
// Юниты: полная валидация структуры
const g = {};
new Function('g', fs.readFileSync('units.js','utf8') + ';g.UNITS=UNITS;')(g);
const d = {};
new Function('d', fs.readFileSync('data.js','utf8') + '\n' +
  (fs.existsSync('vocab.js') ? fs.readFileSync('vocab.js','utf8') : '') +
  ';d.ZH=ZH_WORDS;d.AR=AR_WORDS;d.PRACTICE=PRACTICE;d.RESOURCES=RESOURCES;d.WL=WORDLISTS;')(d);
let errs = 0;
const fail = (...a) => { console.log('FAIL', ...a); errs++; };

const CYR = /[\u0410-\u044F\u0451]/;          // кириллица
const CJK = /[\u4E00-\u9FFF]/;                // китайские иероглифы
const ARB = /[\u0600-\u06FF]/;                // арабский
const THEMES = new Set(['мест','вопр','глаг','прил','сущ','врем','чис','фраз','частиц','част']);

for(const lang of ['zh','ar']){
  const TARGET = lang === 'zh' ? CJK : ARB;
  const dict = lang === 'zh' ? d.ZH : d.AR;
  const set = new Set(dict.map(w => w.w));
  if(g.UNITS[lang].length !== 8) fail('units count', lang, g.UNITS[lang].length);
  g.UNITS[lang].forEach((u, i) => {
    if(u.id == null || u.id === '') fail('no id', lang, i);
    if(u.n !== i + 1) fail('bad numbering', lang, u.id, 'n=' + u.n);
    if(!u.title || !CYR.test(u.title)) fail('bad title', lang, u.id, u.title);
    if(!u.goal || !CYR.test(u.goal)) fail('bad goal', lang, u.id, u.goal);
    for(const v of u.vocab) if(!set.has(v)) fail('MISSING word', lang, u.id, v);
    if(!u.grammar?.length) fail('no grammar', u.id);
    if(!u.dialogue?.length) fail('no dialogue', u.id);
    if(!u.phrases?.length) fail('no phrases', u.id);
    if(!u.speaking?.length) fail('no speaking', u.id);
    // языковые сцепки: цельной текст — на целевом языке, русская часть — кириллица
    u.grammar.forEach(gr => {
      if(!gr.t || !CYR.test(gr.t)) fail('grammar title not ru', lang, u.id, gr.t);
      if(!gr.note || !CYR.test(gr.note)) fail('grammar note not ru', lang, u.id, (gr.note || '').slice(0, 40));
      gr.ex.forEach(([t, r]) => {
        if(!t || !TARGET.test(t)) fail('ex target wrong lang', lang, u.id, t);
        if(!r || !CYR.test(r)) fail('ex ru not cyrillic', lang, u.id, r);
      });
    });
    u.dialogue.forEach(([t, r]) => {
      if(!t || !TARGET.test(t)) fail('dialogue target wrong lang', lang, u.id, t);
      if(!r || !CYR.test(r)) fail('dialogue ru not cyrillic', lang, u.id, r);
    });
    u.phrases.forEach(([ru, t]) => {
      if(!t || !TARGET.test(t)) fail('phrase target wrong lang', lang, u.id, t);
      if(!ru || !CYR.test(ru)) fail('phrase ru not cyrillic', lang, u.id, ru);
    });
    u.speaking.forEach(t => {
      if(!t || !TARGET.test(t)) fail('speaking wrong lang', lang, u.id, t);
    });
    // экранирование кавычек в data-атрибутах
    [...u.grammar.flatMap(gr => gr.ex.map(e => e[0])), ...u.speaking].forEach(t => {
      if(t.includes('"')) fail('quote in', u.id, t);
    });
  });
  // словарь
  const seen = new Set();
  dict.forEach(w => {
    if(!w.w || seen.has(w.w)) fail('dup/empty word', lang, w.w);
    seen.add(w.w);
    if(!TARGET.test(w.w)) fail('word wrong script', lang, w.w);
    if(!w.ru || !CYR.test(w.ru)) fail('word ru not cyrillic', lang, w.w, w.ru);
    if(!w.t || !THEMES.has(w.t)) fail('bad theme', lang, w.w, w.t);
    if(lang === 'zh'){
      if(!w.p) fail('no pinyin', w.w);
      else if(!/^[A-Za-z\u00C0-\u1EFF\u2026' : ]+$/.test(w.p)) fail('bad pinyin', w.w, w.p);
    }else{
      if(!w.tr) fail('no translit', w.w);
      else if(!/^[A-Za-z\u00C0-\u1EFF\u02B0-\u02FF\u2026\/' -]+$/.test(w.tr)) fail('bad translit', w.w, w.tr);
    }
  });
}
// PRACTICE: задания-монологи на русском (допускается вставка целевого языка как подсказки)
for(const lang of ['zh','ar']){
  const arr = d.PRACTICE?.[lang];
  if(!arr || !arr.length) fail('FAIL PRACTICE', lang);
  else arr.forEach(t => { if(!CYR.test(String(t))) fail('practice not ru', lang, String(t).slice(0, 40)); });
}
if(d.RESOURCES.length < 5) fail('FAIL RESOURCES', d.RESOURCES.length);
if(!d.WL?.length) fail('FAIL WORDLISTS');
// PWA: файлы из sw.js и manifest.json должны существовать на диске
const sw = fs.readFileSync('sw.js', 'utf8');
const assets = [...sw.matchAll(/"\.\/([^"]+)"/g)].map(m => m[1]).filter(a => a);
assets.forEach(a => { if(!fs.existsSync(a)) fail('sw asset missing', a); });
const mf = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));
(mf.icons || []).forEach(ic => { if(!fs.existsSync(ic.src.replace(/^\.\//, ''))) fail('manifest icon missing', ic.src); });
if(!mf.start_url) fail('manifest no start_url');
// HTML: статические id, к которым app.js обращается при загрузке
const html = fs.readFileSync('index.html', 'utf8');
const app = fs.readFileSync('app.js', 'utf8');
const dyn = new Set(['toast','playAll','quizPlay','quizFb','quizInput','quizCheck','quizRes','quizNext','quizRetry',
 'pimsCard','pimsAgain','pimsTimer','pimsReveal','pimsAnswer','pimsSay','expCount','expDone','trainCard','trainAgain',
 'trOpts','trPlay','trReveal','trAnswer','trSay','trNext','hearAgain','hearPlay','hearReveal','hearRev','hearSay2',
 'hearNext','hearCheck','hearRes','roleUnit','rolePlayAll','wordsMore']);
const ids = [...new Set([...app.matchAll(/\$\("#([\w-]+)"\)/g)].map(m => m[1]))].filter(i => !dyn.has(i));
const missing = ids.filter(id => !html.includes(`id="${id}"`));
if(missing.length) fail('missing static ids:', missing);
// иконки: каждый #i-* из app.js должен быть объявлен в SVG-спрайте index.html
const symbols = new Set([...html.matchAll(/<symbol id="([^"]+)"/g)].map(m => m[1]));
const usedIcons = new Set([
  ...[...app.matchAll(/href="#(i-[\w-]+)"/g)].map(m => m[1]),
  ...[...app.matchAll(/\bico\("([\w-]+)"/g)].map(m => 'i-' + m[1]),
  ...[...app.matchAll(/icon:"([\w-]+)"/g)].map(m => 'i-' + m[1]),   // STAGES[].icon → ico(s.icon)
]);
const badIcons = [...usedIcons].filter(i => !symbols.has(i));
if(badIcons.length) fail('missing svg symbols:', badIcons);
const unusedIcons = [...symbols].filter(s => !usedIcons.has(s) && !html.includes(`href="#${s}"`));
if(unusedIcons.length) console.log('note: unused svg symbols:', unusedIcons.join(', '));
// дубликаты id в разметке (ломают querySelector — вернёт первый элемент)
const idList = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
const dupIds = [...new Set(idList.filter((v, i) => idList.indexOf(v) !== i))];
if(dupIds.length) fail('duplicate ids in html:', dupIds);
console.log(errs ? `ERRORS: ${errs}` : 'ALL CHECKS PASSED');
process.exitCode = errs ? 1 : 0;
