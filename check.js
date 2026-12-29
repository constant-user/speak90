const fs = require('fs');
const extraUnits = fs.readdirSync('.').filter(f => /^units-extra-[a-z]+\.js$/.test(f)).sort();
['app.js','data.js','units.js','i18n.js','i18n-en.js','content-i18n.js','sw.js','build-vocab.js', ...extraUnits].forEach(f => {
  try{ new Function(fs.readFileSync(f,'utf8')); console.log('OK syntax', f); }
  catch(e){ console.log('FAIL', f, e.message); process.exitCode = 1; }
});
// Юниты: полная валидация структуры (units.js + units-extra-*.js)
const g = {};
const unitFiles = ['units.js', ...fs.readdirSync('.').filter(f => /^units-extra-[a-z]+\.js$/.test(f)).sort()];
new Function('g', unitFiles.map(f => fs.readFileSync(f, 'utf8')).join('\n') + ';g.UNITS=UNITS;')(g);
const d = {};
new Function('d', fs.readFileSync('data.js','utf8') + '\n' +
  (fs.existsSync('vocab.js') ? fs.readFileSync('vocab.js','utf8') : '') +
  ';d.ZH=ZH_WORDS;d.AR=AR_WORDS;d.EN=(typeof EN_WORDS!=="undefined"?EN_WORDS:[]);d.PRACTICE=PRACTICE;d.RESOURCES=RESOURCES;d.WL=WORDLISTS;')(d);
let errs = 0;
const fail = (...a) => { console.log('FAIL', ...a); errs++; };

const CYR = /[\u0410-\u044F\u0451]/;          // кириллица
const CJK = /[\u4E00-\u9FFF]/;                // китайские иероглифы
const ARB = /[\u0600-\u06FF]/;                // арабский
const THEMES = new Set(['мест','вопр','глаг','прил','сущ','врем','чис','фраз','частиц','част']);

const TARGETS = { zh: CJK, ar: ARB, en: /[A-Za-z]/ };

for(const lang of ['zh','ar','en']){
  const TARGET = TARGETS[lang];
  const dict = lang === 'zh' ? d.ZH : lang === 'ar' ? d.AR : d.EN;
  if(!dict || !dict.length || !g.UNITS[lang]) { fail('no dict/units', lang); continue; }
  const set = new Set(dict.map(w => w.w));
  if(g.UNITS[lang].length < 8) fail('units count', lang, g.UNITS[lang].length);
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
        if(t && CYR.test(t)) fail('ex target has cyrillic', lang, u.id, t);
        if(!r || !CYR.test(r)) fail('ex ru not cyrillic', lang, u.id, r);
      });
    });
    u.dialogue.forEach(([t, r]) => {
      if(!t || !TARGET.test(t)) fail('dialogue target wrong lang', lang, u.id, t);
      if(t && CYR.test(t)) fail('dialogue target has cyrillic', lang, u.id, t);
      if(!r || !CYR.test(r)) fail('dialogue ru not cyrillic', lang, u.id, r);
    });
    u.phrases.forEach(([ru, t]) => {
      if(!t || !TARGET.test(t)) fail('phrase target wrong lang', lang, u.id, t);
      if(t && CYR.test(t)) fail('phrase target has cyrillic', lang, u.id, t);
      if(!ru || !CYR.test(ru)) fail('phrase ru not cyrillic', lang, u.id, ru);
    });
    u.speaking.forEach(t => {
      if(!t || !TARGET.test(t)) fail('speaking wrong lang', lang, u.id, t);
      if(t && CYR.test(t)) fail('speaking has cyrillic', lang, u.id, t);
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
    if(CYR.test(w.w)) fail('word has cyrillic', lang, w.w);
    if(!w.t || !THEMES.has(w.t)) fail('bad theme', lang, w.w, w.t);
    if(lang === 'zh'){
      if(!w.p) fail('no pinyin', w.w);
      else if(!/^[A-Za-z\u00C0-\u1EFF\u2026' : ]+$/.test(w.p)) fail('bad pinyin', w.w, w.p);
    }else if(lang === 'en'){
      if(CYR.test(w.w) || !/^[A-Za-z]/.test(w.w)) fail('word not latin', lang, w.w);
      if(!w.tr) fail('no transcription', w.w);
      else if(CYR.test(w.tr)) fail('transcription has cyrillic', w.w, w.tr);
    }else{
      if(!w.tr) fail('no translit', w.w);
      else if(!/^[A-Za-z\u00C0-\u1EFF\u02B0-\u02FF\u2026\/' -]+$/.test(w.tr)) fail('bad translit', w.w, w.tr);
    }
  });
}
// PRACTICE: задания-монологи на русском (допускается вставка целевого языка как подсказки)
for(const lang of ['zh','ar','en']){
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
// i18n: словарь DICT — ключи на русском, значения без кириллицы, подключён до app.js
const i18nSrc = fs.readFileSync('i18n.js', 'utf8');
const dm = i18nSrc.match(/const DICT = \{([\s\S]*?)\n  \};/);
if(!dm) fail('i18n: DICT not found');
else{
  let DICT = null;
  try{ DICT = new Function('return {' + dm[1] + '\n};')(); }
  catch(e){ fail('i18n: DICT parse', e.message); }
  if(DICT){
    const entries = Object.entries(DICT);
    if(entries.length < 150) fail('i18n: DICT too small', entries.length);
    for(const [k, v] of entries){
      if(k === v) continue;                       // равные ключ/значение — no-op, не перевод
      if(!CYR.test(k)) fail('i18n: key not ru', JSON.stringify(String(k).slice(0, 60)));
      if(CYR.test(String(v))) fail('i18n: value has cyrillic', JSON.stringify(String(k).slice(0, 40)), JSON.stringify(String(v).slice(0, 40)));
    }
  }
}
// i18n-en: английский словарь — те же ключи, что в DICT, значения без кириллицы
if(fs.existsSync('i18n-en.js') && dm){
  const enSrc = fs.readFileSync('i18n-en.js', 'utf8');
  const dme = enSrc.match(/const DICT_EN = \{([\s\S]*?)\n  \};/);
  if(!dme) fail('i18n-en: DICT_EN not found');
  else{
    try{
      const RU = new Function('return {' + dm[1] + '\n};')();
      const EN = new Function('return {' + dme[1] + '\n};')();
      for(const k of Object.keys(RU)){
        if(RU[k] === k) continue;
        if(!(k in EN)) fail('i18n-en: missing key', JSON.stringify(k.slice(0, 60)));
        else if(CYR.test(String(EN[k]))) fail('i18n-en: value has cyrillic', JSON.stringify(k.slice(0, 40)));
        else if(EN[k] === k) fail('i18n-en: untranslated', JSON.stringify(k.slice(0, 40)));
      }
      for(const k of Object.keys(EN)) if(!(k in RU)) fail('i18n-en: extra key', JSON.stringify(k.slice(0, 60)));
    }catch(e){ fail('i18n-en: parse', e.message); }
  }
}
// content-i18n: переводы учебных материалов (слова, грамматика, диалоги, фразы, PRACTICE)
if(!fs.existsSync('content-i18n.js')) fail('content-i18n.js missing');
else{
  const cg = {};
  try{
    new Function('g', [
      fs.readFileSync('data.js','utf8'),
      fs.existsSync('vocab.js') ? fs.readFileSync('vocab.js','utf8') : '',
      ...unitFiles.map(f => fs.readFileSync(f,'utf8')),
      fs.readFileSync('content-i18n.js','utf8'),
      'g.CONTENT_I18N=CONTENT_I18N;g.PRACTICE_I18N=PRACTICE_I18N;g.UNITS=UNITS;g.ZH=ZH_WORDS;g.AR=AR_WORDS;g.EN=(typeof EN_WORDS!=="undefined"?EN_WORDS:[]);g.PRACTICE=PRACTICE;'
    ].join('\n'))(cg);
  }catch(e){ fail('content-i18n: load/parse', e.message); }
  if(cg.CONTENT_I18N){
    const CI = cg.CONTENT_I18N, PI = cg.PRACTICE_I18N || {};
    if(CYR.test(JSON.stringify(CI))) fail('content-i18n: cyrillic leaked into CONTENT_I18N');
    if(CYR.test(JSON.stringify(PI))) fail('content-i18n: cyrillic leaked into PRACTICE_I18N');
    const CI_TARGETS = { zh:['en'], ar:['en','zh'], en:['zh'] };
    const strictOk = (tl, s) => {
      s = String(s == null ? '' : s).trim();
      if(!s || CYR.test(s)) return false;
      if(tl === 'en') return /[A-Za-z]/.test(s) && !ARB.test(s) && !CJK.test(s);
      return CJK.test(s) && !ARB.test(s);
    };
    const textOk = (tl, s) => {
      s = String(s == null ? '' : s).trim();
      if(!s || CYR.test(s)) return false;
      return tl === 'en' ? /[A-Za-z]/.test(s) : CJK.test(s);
    };
    const wordSrc = { zh: cg.ZH, ar: cg.AR, en: cg.EN };
    for(const c of ['zh','ar','en']){
      for(const tl of CI_TARGETS[c]){
        const cm = CI.units && CI.units[c] && CI.units[c][tl];
        if(!cm){ fail('content-i18n: no units for', c, tl); }
        else cg.UNITS[c].forEach(u => {
          const m = cm[u.id];
          if(!m){ fail('content-i18n: missing unit', c, tl, u.id); return; }
          if(!u.i18n || !u.i18n[tl]) fail('content-i18n: IIFE unit i18n missing', c, tl, u.id);
          if(!Array.isArray(m.grammar) || m.grammar.length !== u.grammar.length) fail('content-i18n: grammar len', c, tl, u.id);
          else u.grammar.forEach((gr, gi) => {
            const mg = m.grammar[gi];
            if(!mg){ fail('content-i18n: missing grammar', c, tl, u.id, gi); return; }
            if(!textOk(tl, mg.t)) fail('content-i18n: grammar title bad', c, tl, u.id, gi, String(mg.t).slice(0,40));
            if(!textOk(tl, mg.note)) fail('content-i18n: grammar note bad', c, tl, u.id, gi, String(mg.note).slice(0,40));
            if(!Array.isArray(mg.ex) || mg.ex.length !== gr.ex.length) fail('content-i18n: ex len', c, tl, u.id, gi);
            else mg.ex.forEach((x, xi) => {
              if(!strictOk(tl, x)) fail('content-i18n: ex bad', c, tl, u.id, gi, xi, String(x).slice(0,40));
              if(x === gr.ex[xi][0]) fail('content-i18n: ex untranslated', c, tl, u.id, gi, xi);
            });
          });
          const chkPair = (name, srcArr, trArr, srcIdx) => {
            if(!Array.isArray(trArr) || trArr.length !== srcArr.length){ fail('content-i18n: '+name+' len', c, tl, u.id); return; }
            trArr.forEach((x, i) => {
              if(!strictOk(tl, x)) fail('content-i18n: '+name+' bad', c, tl, u.id, i, String(x).slice(0,40));
              if(x === srcArr[i][srcIdx]) fail('content-i18n: '+name+' untranslated', c, tl, u.id, i);
            });
          };
          chkPair('dialogue', u.dialogue, m.dialogue, 0);
          chkPair('phrases', u.phrases, m.phrases, 1);
        });
        const wm = CI.words && CI.words[c] && CI.words[c][tl];
        if(!wm) fail('content-i18n: no words for', c, tl);
        else{
          wordSrc[c].forEach(w => {
            if(!Object.prototype.hasOwnProperty.call(wm, w.w)) fail('content-i18n: missing word', c, tl, w.w);
            else if(!strictOk(tl, wm[w.w])) fail('content-i18n: bad word value', c, tl, w.w, String(wm[w.w]).slice(0,40));
            if(w[tl] !== wm[w.w]) fail('content-i18n: IIFE word not attached', c, tl, w.w);
          });
          const extra = Object.keys(wm).filter(k => !wordSrc[c].some(w => w.w === k));
          if(extra.length) fail('content-i18n: extra words', c, tl, extra.slice(0,3).join(', '));
        }
        const pm = PI[c] && PI[c][tl];
        if(!Array.isArray(pm) || !pm.length) fail('content-i18n: no practice', c, tl);
        else{
          if(pm.length !== cg.PRACTICE[c].length) fail('content-i18n: practice len', c, tl);
          pm.forEach((x, i) => {
            if(!textOk(tl, x)) fail('content-i18n: practice bad', c, tl, i, String(x).slice(0,40));
            if(x === cg.PRACTICE[c][i]) fail('content-i18n: practice untranslated', c, tl, i);
          });
        }
      }
    }
  }
}
// HTML: статические id, к которым app.js обращается при загрузке
const html = fs.readFileSync('index.html', 'utf8');
// i18n: подключён до app.js
const i18nPos = html.indexOf('src="i18n.js"');
const appPos = html.indexOf('src="app.js"');
if(i18nPos < 0) fail('index.html: i18n.js not included');
else if(appPos >= 0 && i18nPos > appPos) fail('index.html: i18n.js must load before app.js');
const i18nEnPos = html.indexOf('src="i18n-en.js"');
if(i18nEnPos < 0) fail('index.html: i18n-en.js not included');
else if(i18nPos >= 0 && i18nEnPos < i18nPos) fail('index.html: i18n-en.js must load after i18n.js');
// content-i18n: после всех units*.js и до i18n.js / app.js; подключён в sw.js
const contentPos = html.indexOf('src="content-i18n.js"');
if(contentPos < 0) fail('index.html: content-i18n.js not included');
else{
  const unitPos = Math.max(...unitFiles.map(f => html.indexOf('src="' + f + '"')));
  if(unitPos >= 0 && contentPos < unitPos) fail('index.html: content-i18n.js must load after units*.js');
  if(i18nPos >= 0 && contentPos > i18nPos) fail('index.html: content-i18n.js must load before i18n.js');
  if(appPos >= 0 && contentPos > appPos) fail('index.html: content-i18n.js must load before app.js');
}
if(!sw.includes('"./content-i18n.js"')) fail('sw.js: content-i18n.js missing from ASSETS');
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
// Проверяем чистую функцию без запуска браузерной части app.js.
const matcherSource = fs.readFileSync('app.js','utf8').match(/^function matchesTranslation\([\s\S]*?^\}/m);
if(!matcherSource) fail('matchesTranslation missing');
else {
  const match = new Function(matcherSource[0] + '\nreturn matchesTranslation;')();
  for(const [input, expected, ok] of [
    ['кот','какой, который',false], ['который','какой, который',true],
    ['и','с, и',true], ['  ВСЕ   ВМЕСТЕ!','все, все вместе',true],
    ['елка','ёлка',true], ['cat','cat / feline',true],
    ['предложение','частица (предложение)',false], ['частица','частица (предложение)',true],
    ['...','тест',false], ['не знаю','незнаю',false],
    ['книга','книга; том',true], ['на','на самом деле',false]
  ]) if(match(input, expected) !== ok) fail('translation:', input, expected);
}
// Быстрый старт с главной. Проверяем приоритет, размер и пустую колоду.
const quickSource = fs.readFileSync('app.js','utf8').match(/^function quickDeck\([\s\S]*?^\}/m);
if(!quickSource) fail('quickDeck missing');
else {
  const quick = new Function('dueCards','mistakeCards','shuffle',
    quickSource[0] + '\nreturn quickDeck;')(
    lang => ({due: lang === 'zh' ? ['due'] : [], fresh: lang === 'empty' ? [] : [1,2,3,4,5,6]}),
    lang => ['zh','ar'].includes(lang) ? ['wrong'] : [], a => a);
  if(quick('zh').words.join() !== 'due') fail('quick: due first');
  if(quick('ar').words.join() !== 'wrong') fail('quick: mistakes before new');
  if(quick('en').words.length !== 5) fail('quick: limit');
  if(quick('empty').words.length) fail('quick: empty');
}
console.log(errs ? `ERRORS: ${errs}` : 'ALL CHECKS PASSED');
process.exitCode = errs ? 1 : 0;
