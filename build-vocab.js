/* ============================================================
   СБОРКА СЛОВАРЯ: src/vocab/*.js → vocab.js (для браузера)
   Запуск:  node build-vocab.js
   Правила отбора (уровень Oxford 3000):
   1) первыми идут ядро (Tier-1, отобрано вручную по частотности),
      затем тематические части (Tier-2/3);
   2) дубликаты отбрасываются (приоритет: data.js → ядро → части);
   3) строгая валидация: письмо, кириллица перевода, темы,
      пиньинь/транслит — как в check.js.
   ============================================================ */
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, 'src', 'vocab');
const THEMES = new Set(['мест','вопр','глаг','прил','сущ','врем','чис','фраз','частиц','част']);
const CYR  = /[\u0410-\u044F\u0451]/;
const CJK  = /[\u4E00-\u9FFF]/;
const ARB  = /[\u0600-\u06FF]/;
const PY   = /^[A-Za-z\u00C0-\u1EFF\u2026' : ]+$/;
const TR   = /^[A-Za-z\u00C0-\u1EFF\u02B0-\u02FF\u2026\/' -]+$/;
const ENW  = /^[A-Za-z][A-Za-z'’-]*(?:[ ][A-Za-z'’-]+)*$/;   /* слово или словосочетание */
const EN_TR = /^[A-Za-z\u00C0-\u02FF\u0300-\u036F\u0370-\u03FF\u1E00-\u1EFF\u2026\/' .\-–:]+$/;  /* IPA (в т.ч. θ, æ, ʃ) */

/* ядро важнее тематических частей */
const files = fs.readdirSync(DIR)
  .filter(f => f.endsWith('.js') && f !== 'build.js')
  .sort((a, b) => (a.includes('core') ? 0 : 1) - (b.includes('core') ? 0 : 1) || a.localeCompare(b));

const src = fs.readFileSync(path.join(__dirname, 'data.js'), 'utf8');
function sliceConst(name){
  const i = src.indexOf('const ' + name + ' = [');
  if(i < 0) throw new Error(name + ' not found');
  const j = src.indexOf('\n];', i);
  return src.slice(i, j);
}
const existing = { zh: new Set(), ar: new Set(), en: new Set() };
function collect(name, lang){
  for(const m of sliceConst(name).matchAll(/\{w:"([^"]+)"[^}]*\}/g)){
    if(!/t:"skip"/.test(m[0])) existing[lang].add(m[1]);   // skip-записи отфильтровываются в data.js
  }
}
collect('ZH_WORDS', 'zh');
collect('AR_WORDS', 'ar');
if(/const EN_WORDS = \[/.test(src)) collect('EN_WORDS', 'en');

let errs = 0;
const fail = (...a) => { console.log('FAIL', ...a); errs++; };
const out = { zh: [], ar: [], en: [] };
const dup = { zh: 0, ar: 0, en: 0 };

for(const f of files){
  let arr;
  try { arr = require(path.join(DIR, f)); }
  catch(e){ fail('parse', f, e.message); continue; }
  if(!Array.isArray(arr)){ fail('not an array', f); continue; }
  const lang = f.startsWith('zh') ? 'zh' : f.startsWith('ar') ? 'ar' : f.startsWith('en') ? 'en' : null;
  if(!lang){ fail('unknown lang', f); continue; }
  const local = new Set();
  for(const e of arr){
    if(!e || typeof e.w !== 'string' || !e.w.trim()){ fail('empty w', f); continue; }
    const w = e.w.trim();
    if(local.has(w)){ dup[lang]++; continue; }              // дубль внутри файла
    local.add(w);
    if(existing[lang].has(w)){ dup[lang]++; continue; }     // уже есть в data.js / ядре
    existing[lang].add(w);
    if(!THEMES.has(e.t)) fail('bad theme', f, w, e.t);
    if(!e.ru || !CYR.test(e.ru)) fail('bad ru', f, w, JSON.stringify(e.ru));
    /* латиница в переводе — только аббревиатуры капсом (SIM, WiFi… — через дефис допустимо) */
    if(/[a-z]/.test(e.ru || '') || /[A-Z][a-z]/.test(e.ru || '')) fail('latin in ru', f, w, JSON.stringify(e.ru));
    if(lang === 'zh'){
      if(!CJK.test(w)) fail('bad script', f, w);
      if(!e.p || !PY.test(e.p)) fail('bad pinyin', f, w, JSON.stringify(e.p));
    }else if(lang === 'en'){
      /* английский: латиница (слово или словосочетание), IPA-транскрипция без кириллицы */
      if(!ENW.test(w)) fail('bad script', f, w);
      if(!e.tr || !EN_TR.test(e.tr)) fail('bad transcription', f, w, JSON.stringify(e.tr));
    }else{
      if(!ARB.test(w)) fail('bad script', f, w);
      if(!e.tr || !TR.test(e.tr)) fail('bad translit', f, w, JSON.stringify(e.tr));
    }
    out[lang].push(lang === 'zh'
      ? { w, p: e.p, ru: e.ru, t: e.t }
      : { w, tr: e.tr, ru: e.ru, t: e.t });
  }
  console.log(`${f}: +${arr.length} записей`);
}

/* ---- запись vocab.js (порядок: ядро → тематические части) ---- */
const fmt = arr => arr.map(e => JSON.stringify(e)).join(',\n');
const banner = '/* АВТОСБОРКА — источник: src/vocab/*.js, пересборка: node build-vocab.js */\n';
fs.writeFileSync(path.join(__dirname, 'vocab.js'),
  banner + 'ZH_WORDS.push(\n' + fmt(out.zh) + '\n);\n' +
           'AR_WORDS.push(\n' + fmt(out.ar) + '\n);\n' +
           (out.en.length ? 'EN_WORDS.push(\n' + fmt(out.en) + '\n);\n' : ''));

console.log(`\nитого: кит. +${out.zh.length}, араб. +${out.ar.length}, англ. +${out.en.length}, дублей отброшено: ${dup.zh + dup.ar + dup.en}`);
console.log(`словарь: кит. ${existing.zh.size} слов, араб. ${existing.ar.size} слов, англ. ${existing.en.size} слов`);
console.log(`vocab.js: ${(fs.statSync(path.join(__dirname, 'vocab.js')).size / 1024).toFixed(0)} КБ`);
if(errs){ console.log(`ERRORS: ${errs}`); process.exitCode = 1; }
else console.log('VOCAB BUILD OK');
