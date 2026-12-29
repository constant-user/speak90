/* ================= ЛОГИКА ПРИЛОЖЕНИЯ =================
   Курс разговорной речи: 3 языка, 12 юнитов по 5 этапов.
   Аудио: интервальные повторения, пары фраз и тренировка 5×5.
   Карточки: SRS-повторение, типы проверки и режимы показа.
   Речь: слушай и говори, роль-плей, монологи, диктофон.
   Словарь: поиск, карточка действий, SRS.
====================================================== */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

const LS = {
  get(k, d){ try{ return JSON.parse(localStorage.getItem("s90_"+k)) ?? d; }catch(e){ return d; } },
  set(k, v){ try{ localStorage.setItem("s90_"+k, JSON.stringify(v)); }catch(e){ /* приватный режим / квота — молча продолжаем */ } },
};

function dayKey(d){
  d = d || new Date();
  return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0");
}
function todayKey(){ return dayKey(new Date()); }
function yesterdayKey(){
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return dayKey(d);
}

const STATE_KEYS = ["xpDay","xp","goal","streak","learned","srs","audioSrs","units",
                    "notes","autoSpeak","autoSpeakA","cardShow","cardTest","rate","lang",
                    "cardDeck","cardSize","cardTheme","lastStage","lastTest","theme","history",
                    "cardSession"];

let state = {
  xpDay: LS.get("xpDay",""), xp: LS.get("xp",0), goal: LS.get("goal",100),
  streak: LS.get("streak",{last:"",count:0}),
  learned: LS.get("learned",{}),          // {zh:{слово:true}, ar:{...}}
  srs: LS.get("srs",{}),                  // Pleco-SRS: {lang:{слово:{s,e,due}}}
  audioSrs: LS.get("audioSrs",{}),        // SRS фраз аудио-режимов
  units: LS.get("units",{}),              // {lang:{uid:{stages:[5 bool], score}}}
  notes: LS.get("notes",[]),
  autoSpeak: LS.get("autoSpeak",true),
  autoSpeakA: LS.get("autoSpeakA",true),
  cardShow: LS.get("cardShow","w"),
  cardTest: LS.get("cardTest","self"),
  cardDeck: LS.get("cardDeck","all"),       // колода: all (всё) / due (к повторению) / new (новые)
  cardSize: LS.get("cardSize",10),          // размер сессии: 10 / 20 / 50
  cardTheme: LS.get("cardTheme",""),        // тема слов для сессии ("" = все)
  rate: LS.get("rate",0.9),                 // скорость речи: 0.75 / 0.9 / 1.05
  lang: LS.get("lang","zh"),                // единый язык обучения для всех разделов
  lastStage: LS.get("lastStage",null),      // последнее место в уроке: {lang, uid, stage}
  lastTest: LS.get("lastTest",null),        // последний тест: {lang, uid, wrong:[], ...}
  theme: LS.get("theme","dark"),            // тема интерфейса: dark / light / auto
  history: LS.get("history",{}),            // XP по дням: {"YYYY-MM-DD": number}
  cardSession: LS.get("cardSession",null),   // активная сессия карточек: {lang, words, idx, stats}
};
function save(){ STATE_KEYS.forEach(k => LS.set(k, state[k])); }

/* ---------- тема интерфейса (тёмная / светлая / авто) ---------- */
const THEME_COLORS = { dark:"#0f1419", light:"#f5f5f8" };
function normalizeTheme(v){ return v === "light" || v === "auto" ? v : "dark"; }
function systemPrefersLight(){
  try{ return !!(window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches); }catch(e){ return false; }
}
function resolveTheme(theme){
  const t = normalizeTheme(theme === undefined ? state.theme : theme);
  return t === "auto" ? (systemPrefersLight() ? "light" : "dark") : t;
}
function applyTheme(){
  const resolved = resolveTheme();
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
  const cs = document.querySelector('meta[name="color-scheme"]');
  if(cs) cs.content = resolved;
  const tc = document.querySelector('meta[name="theme-color"]');
  if(tc) tc.content = THEME_COLORS[resolved];
}
function syncThemeUi(){
  const mode = normalizeTheme(state.theme);
  $$("#themeSeg .seg-btn").forEach(b => {
    const on = b.dataset.theme === mode;
    b.classList.toggle("active", on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
  });
}
function setTheme(v){
  state.theme = normalizeTheme(v); save(); applyTheme(); syncThemeUi();
}
$$("#themeSeg .seg-btn").forEach(b => b.onclick = () => setTheme(b.dataset.theme));
try{
  const mq = window.matchMedia ? matchMedia("(prefers-color-scheme: light)") : null;
  if(mq){
    const onSysTheme = () => { if(normalizeTheme(state.theme) === "auto") applyTheme(); };
    if(mq.addEventListener) mq.addEventListener("change", onSysTheme);
    else if(mq.addListener) mq.addListener(onSysTheme);
  }
}catch(e){}

/* ---------- XP / стрик ---------- */
function currentStreak(){
  const tk = todayKey();
  if(state.streak.last === tk || state.streak.last === yesterdayKey()) return +state.streak.count || 0;
  return 0;
}
function renderTop(){
  const t = todayKey();
  if(state.xpDay !== t){ state.xpDay = t; state.xp = 0; }
  const sc = currentStreak();
  $("#streakBadge").innerHTML = ico("flame") + `<span>${sc}</span>`;
  $("#hStreak").innerHTML = ico("flame") + `&nbsp;${sc}`;
  const srsCount = $("#srsCount");
  if(srsCount) srsCount.textContent = String(sc);
  $("#xpChip").innerHTML = ico("star") + `<span>${state.xp}/${state.goal} XP</span>`;
  const pct = Math.min(100, Math.round(state.xp / state.goal * 100));
  $("#miniFill").style.width = pct + "%";
  $("#goalFill").style.width = pct + "%";
  $("#hXp").textContent = `${state.xp}/${state.goal}`;
}
function addXp(n){
  const t = todayKey();
  if(state.xpDay !== t){ state.xpDay = t; state.xp = 0; }
  state.xp += n;
  state.history = state.history || {};
  state.history[t] = Math.max(0, (+state.history[t] || 0) + (+n || 0));
  if(state.streak.last !== t){
    state.streak.count = (state.streak.last === yesterdayKey()) ? state.streak.count + 1 : 1;
    state.streak.last = t;
  }
  save(); renderTop();
}

/* ---------- сеть: офлайн-баннер ---------- */
let offlineNotice = false;
function updateOfflineBar(offline, announce = true){
  const bar = $("#offlineBar");
  if(bar) bar.hidden = !offline;
  if(offline){ offlineNotice = true; return; }
  if(offlineNotice){
    offlineNotice = false;
    if(announce) toast("Соединение восстановлено");
  }
}
window.addEventListener("offline", () => updateOfflineBar(true));
window.addEventListener("online", () => updateOfflineBar(false));
updateOfflineBar(navigator.onLine === false, false);

/* ---------- TTS ----------
   Мобильные браузеры (iOS Safari / Android Chrome) «глотают» речь, если:
   1) голоса ещё не загружены (getVoices() пуст при первом вызове),
   2) страница не получила ни одного пользовательского жеста с речью,
   3) первый вызов speak() после cancel() не доходит до движка.
   Поэтому: фоновая подгрузка голосов, разблокировка аудио на первом жесте,
   отложенный вызов при пустом списке голосов и один автоматический повтор. */
const TTS = {
  supported: typeof window !== "undefined" && "speechSynthesis" in window,
  voices: [],
  unlocked: false,
  load(){
    if(!this.supported) return;
    try{
      const v = speechSynthesis.getVoices();
      if(v && v.length) this.voices = v;
    }catch(e){}
  },
};
function ttsPickVoice(lang){
  if(!TTS.voices.length) TTS.load();
  const prefix = lang === "zh" ? "zh" : lang === "ar" ? "ar" : lang === "en" ? "en" : "ru";
  const exact  = lang === "zh" ? "zh-CN" : lang === "ar" ? "ar-SA" : lang === "en" ? "en-US" : "ru-RU";
  const normL = v => String(v.lang || "").replace("_", "-");
  return TTS.voices.find(v => normL(v) === exact) ||
         TTS.voices.find(v => normL(v).startsWith(prefix)) || null;
}
function ttsLangOf(lang){
  return lang === "zh" ? "zh-CN" : lang === "ar" ? "ar-SA" : lang === "en" ? "en-US" : "ru-RU";
}
if(TTS.supported){
  TTS.load();
  try{
    if(typeof speechSynthesis.addEventListener === "function")
      speechSynthesis.addEventListener("voiceschanged", () => TTS.load());
  }catch(e){}
  let tries = 0;                       // iOS отдаёт голоса с задержкой — опрашиваем
  const iv = setInterval(() => {
    TTS.load();
    if(TTS.voices.length || ++tries >= 40) clearInterval(iv);
  }, 250);
  /* разблокировка: первая «речевая» операция должна случиться по жесту пользователя */
  const unlock = () => {
    if(TTS.unlocked) return;
    TTS.unlocked = true;
    try{
      const u = new SpeechSynthesisUtterance(" ");
      u.lang = "ru-RU"; u.volume = 0;
      speechSynthesis.speak(u);
      setTimeout(() => { try{ speechSynthesis.resume(); }catch(e){} }, 120);  // iOS-фикс
    }catch(e){}
    ["pointerdown","touchend","keydown"].forEach(ev =>
      window.removeEventListener(ev, unlock));
  };
  ["pointerdown","touchend","keydown"].forEach(ev =>
    window.addEventListener(ev, unlock, {passive:true}));
}
let speakSeq = 0;                      // токен: отложенные фразы устаревают при новом вызове
let curTok = null;                     // токен текущей попытки: гасит «мёртвые» onend отменённых реплик
function ttsChunk(text){               // длинный текст → по предложениям (iOS обрывает >~200 символов)
  const s = String(text).replace(/\s+/g, " ").trim();
  if(s.length <= 170) return [s];
  const out = [];
  let cur = "";
  const sents = s.match(/[^.!?。！？…]+[.!?。！？…]*/g) || [s];
  for(const raw of sents){
    const tk = raw.trim();
    if(!tk) continue;
    if(cur && (cur + " " + tk).length > 170){ out.push(cur); cur = tk; }
    else cur = cur ? cur + " " + tk : tk;
    while(cur.length > 170){ out.push(cur.slice(0, 170)); cur = cur.slice(170); }
  }
  if(cur) out.push(cur);
  return out.filter(Boolean);
}
/* одна попытка произнести кусок. Если движок молчит — «лестница» стратегий:
   1) голос + пауза после cancel() (Android глотает speak() в том же тике),
   2) resume() после cancel (iOS-фикс) и повторный выбор голоса,
   3) без u.voice — голос выбирает сама система. */
function speechRateFor(lang, rateMul){
  const baseRate = lang === "zh" ? 0.85 : lang === "ru" ? 1 : 0.9;
  const rate = baseRate * ((state.rate || 0.9) / 0.9) * (rateMul || 1);
  return Math.max(0.5, Math.min(1.5, rate));
}
function ttsAttempt(text, lang, seq, attempt, onDone, rateMul){
  if(seq !== speakSeq) return;
  const tok = {};
  curTok = tok;
  const L = ttsLangOf(lang);
  const rate = speechRateFor(lang, rateMul);
  try{ speechSynthesis.cancel(); }catch(e){}
  try{ if(speechSynthesis.paused) speechSynthesis.resume(); }catch(e){}
  setTimeout(() => {
    if(seq !== speakSeq || curTok !== tok) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = L; u.rate = rate; u.volume = 1;
    if(attempt < 2){ const v = ttsPickVoice(lang); if(v) u.voice = v; }
    let started = false, ended = false, ka = 0;
    const finish = ok => {
      if(ended) return;
      ended = true;
      if(ka){ clearInterval(ka); ka = 0; }
      if(seq !== speakSeq || curTok !== tok) return;
      if(ok){ if(onDone) onDone(); }
      else if(attempt < 2) ttsAttempt(text, lang, seq, attempt + 1, onDone, rateMul);
      else ttsWarn(lang);
    };
    u.onstart = () => { started = true; };
    u.onend = () => finish(true);
    u.onerror = () => finish(false);
    try{ speechSynthesis.speak(u); }catch(e){ finish(false); return; }
    /* iOS/Android: движок «засыпает» на длинной речи — будим, пока она идёт */
    ka = setInterval(() => {
      if(ended || curTok !== tok){ if(ka){ clearInterval(ka); ka = 0; } return; }
      try{ speechSynthesis.resume(); }catch(e){}
    }, 6000);
    setTimeout(() => { if(!started && !ended) finish(false); }, 1100);
    /* страховка: onend не пришёл, но речь явно шла дольше нормы */
    setTimeout(() => { if(started && !ended) finish(true); }, Math.max(6000, text.length * 160));
  }, attempt === 0 ? 80 : 180);
}
function ttsWarn(lang){
  if(TTS.warned) return;
  TTS.warned = true;
  const msg = "Звук не воспроизводится — проверьте голоса в настройках или откройте сайт в Chrome / Safari";
  const hint = document.getElementById("ttsHint");
  if(hint && !hint.textContent) hint.textContent = msg;
  try{ toast(msg); }catch(e){}
}
function speak(text, lang, rateMul){
  if(!TTS.supported || !text) return;
  TTS.load();
  const seq = ++speakSeq;
  const parts = ttsChunk(text);
  const step = i => {
    if(seq !== speakSeq || i >= parts.length) return;
    ttsAttempt(parts[i], lang, seq, 0, () => step(i + 1), rateMul);
  };
  step(0);
}
/* проверка: действительно ли озвучивается фраза (для настроек) → Promise<bool> */
function ttsProbe(text, lang){
  return new Promise(resolve => {
    if(!TTS.supported || !ttsPickVoice(lang)) return resolve(false);
    const seq = ++speakSeq;
    curTok = null;
    let done = false;
    const finish = ok => { if(!done){ done = true; resolve(ok); } };
    try{ speechSynthesis.cancel(); }catch(e){}
    setTimeout(() => {
      if(seq !== speakSeq) return finish(false);
      const u = new SpeechSynthesisUtterance(text);
      u.lang = ttsLangOf(lang);
      const v = ttsPickVoice(lang); if(v) u.voice = v;
      u.onstart = () => finish(true);
      u.onerror = () => finish(false);
      try{ speechSynthesis.speak(u); }catch(e){ finish(false); }
      setTimeout(() => finish(false), 1500);
    }, 140);
  });
}

/* Отложенные воспроизведения: чтобы речь не «заигрывала» после перехода на другой экран */
let speakTimers = [];
function sched(fn, ms){
  const id = setTimeout(fn, ms);
  speakTimers.push(id);
  if(speakTimers.length > 60) speakTimers.splice(0, 30);
  return id;
}
function stopAllSpeech(){
  speakTimers.forEach(id => clearTimeout(id));
  speakTimers = [];
  speakSeq++;                          // отменяем и «отложенные» фразы speak()
  curTok = null;                       // гасим текущую попытку (не дожидаемся её onend)
  if("speechSynthesis" in window) speechSynthesis.cancel();
}

/* ---------- Распознавание речи (Web Speech API) ---------- */
const SRClass = window.SpeechRecognition || window.webkitSpeechRecognition;
function recognize(lang){
  if(!SRClass) return Promise.resolve(null);
  return new Promise(resolve => {
    let done = false;
    const finish = v => { if(!done){ done = true; resolve(v); } };
    try{
      const r = new SRClass();
      r.lang = ttsLangOf(lang);
      r.interimResults = false;
      r.maxAlternatives = 1;
      r.onresult = e => finish(e.results[0][0].transcript || "");
      r.onerror = () => finish(null);
      r.onend = () => finish(null);
      r.start();
      setTimeout(() => { try{ r.stop(); }catch(e){} }, 6000);
    }catch(e){ finish(null); }
  });
}
function norm(s){ return (s||"").toLowerCase().replace(/[.,!?;:،؟！？\s]/g,""); }
// Принимаем целый перевод или отдельное словарное значение.
// Разделители внутри пояснений не начинают новый вариант ответа.
function matchesTranslation(value, translation){
  const clean = s => s.normalize("NFC").toLowerCase().replace(/ё/g,"е")
    .replace(/[.!?؟。！？…]/g,"").replace(/\s+/g," ").trim();
  const answer = clean(value);
  if(!/[\p{L}\p{N}]/u.test(answer)) return false;
  if(answer === clean(translation)) return true;
  const meanings = translation.replace(/\([^()]*\)/g," ");
  return [meanings, ...meanings.split(/[,;،؛/]/)].some(part => clean(part) === answer);
}

function lev(a,b){
  const m = a.length, n = b.length;
  if(!m) return n; if(!n) return m;
  let prev = Array.from({length:n+1}, (_,i)=>i);
  for(let i=1;i<=m;i++){
    const cur = [i];
    for(let j=1;j<=n;j++)
      cur[j] = Math.min(prev[j]+1, cur[j-1]+1, prev[j-1] + (a[i-1]===b[j-1]?0:1));
    prev = cur;
  }
  return prev[n];
}
function similarity(a,b){
  const A = norm(a), B = norm(b);
  if(!A || !B) return 0;
  return Math.max(0, Math.round((1 - lev(A,B) / Math.max(A.length,B.length)) * 100));
}

/* ---------- Утилиты ---------- */
function shuffle(a){ a=[...a]; for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];} return a; }
/* ---------- локализация учебных материалов (content-i18n.js) ----------
   Переводы материалов (слова, грамматика, глоссы диалогов/фраз/примеров)
   используются, когда язык интерфейса не русский и не совпадает с языком
   курса. Иначе возвращаются исходные русские данные. */
function contentTl(lang){
  const ui = (typeof getUiLang === "function") ? getUiLang() : "ru";
  if(ui === "ru" || ui === lang) return null;
  if(typeof CONTENT_I18N === "undefined" || !CONTENT_I18N.units) return null;
  return (CONTENT_I18N.units[lang] && CONTENT_I18N.units[lang][ui]) ? ui : null;
}
/* ключ контента для сессий (аудио/речь): зависит от языка курса и перевода */
function contentKey(lang){ return lang + "|" + (contentTl(lang) || "ru"); }
/* словарь по языку курса (копии слов с локализованным переводом .ru) */
const _wordsCache = {};
function wordsRaw(lang){ return lang === "ar" ? AR_WORDS : lang === "en" ? EN_WORDS : ZH_WORDS; }
function wordsOf(lang){
  const raw = wordsRaw(lang);
  const tl = contentTl(lang);
  if(!tl) return raw;
  const key = lang + "|" + tl;
  if(!_wordsCache[key])
    _wordsCache[key] = raw.map(w => (w[tl] ? Object.assign({}, w, {ru: w[tl]}) : w));
  return _wordsCache[key];
}
/* юниты по языку курса (копии с локализованными заметками/глоссами) */
const _unitsCache = {};
function unitsOf(lang){
  const raw = UNITS[lang] || [];
  const tl = contentTl(lang);
  if(!tl) return raw;
  const key = lang + "|" + tl;
  if(_unitsCache[key]) return _unitsCache[key];
  return (_unitsCache[key] = raw.map(u => {
    const m = u.i18n && u.i18n[tl];
    if(!m) return u;
    return Object.assign({}, u, {
      grammar: u.grammar.map((g, gi) => {
        const mg = (m.grammar || [])[gi] || {};
        return Object.assign({}, g, {
          t: mg.t != null ? mg.t : g.t,
          note: mg.note != null ? mg.note : g.note,
          ex: g.ex.map((e, ei) => [e[0], (mg.ex && mg.ex[ei] != null) ? mg.ex[ei] : e[1]]),
        });
      }),
      dialogue: u.dialogue.map((e, ei) => [e[0], (m.dialogue && m.dialogue[ei] != null) ? m.dialogue[ei] : e[1]]),
      phrases: u.phrases.map((e, ei) => [(m.phrases && m.phrases[ei] != null) ? m.phrases[ei] : e[0], e[1]]),
    });
  }));
}
/* практические задания (PRACTICE) с локализацией */
function practiceOf(lang){
  const tl = contentTl(lang);
  if(tl && typeof PRACTICE_I18N !== "undefined" && PRACTICE_I18N[lang] && PRACTICE_I18N[lang][tl])
    return PRACTICE_I18N[lang][tl];
  return PRACTICE[lang] || [];
}
/* названия языков для интерфейса */
const LANG_NAME = { zh:"Китайский", ar:"Арабский", en:"Английский" };
const LANG_NAME_LOWER = { zh:"китайский", ar:"арабский", en:"английский" };
function langName(lang){ return LANG_NAME[lang] || LANG_NAME.zh; }
function langNameLower(lang){ return LANG_NAME_LOWER[lang] || LANG_NAME_LOWER.zh; }
function wordOf(lang, w){ return wordsOf(lang).find(x => x.w === w); }
function esc(s){ return String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c])); }
/* SVG-иконка из спрайта (index.html) */
function ico(n, cls){ return `<svg class="ic${cls ? " " + cls : ""}" aria-hidden="true" focusable="false"><use href="#i-${n}"/></svg>`; }
/* убрать пиктограммы-эмодзи из служебных строк (тосты, подсказки) */
const EMOJI_RE = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{2712}\u{2714}-\u{2716}\u{2718}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/gu;
function stripEmoji(s){ return String(s).replace(EMOJI_RE, "").replace(/\s{2,}/g, " ").trim(); }
function toast(msg){
  let el = $("#toast");
  if(!el){
    el = document.createElement("div"); el.id = "toast";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    el.setAttribute("aria-atomic", "true");
    document.body.appendChild(el);
  }
  el.textContent = stripEmoji(msg); el.classList.add("show");
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove("show"), 2600);
}
/* прокрутка наверх с учётом prefers-reduced-motion */
const REDUCED_MOTION = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : {matches:false};
function scrollTopSmooth(){
  window.scrollTo({top:0, behavior: REDUCED_MOTION.matches ? "auto" : "smooth"});
}
/* фокус-трап для открытых модальных окон (Tab / Shift+Tab) */
function trapFocus(modal, e){
  if(!modal || modal.hidden || e.key !== "Tab") return;
  const items = [...modal.querySelectorAll('button,a[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')]
    .filter(el => !el.disabled && !el.hidden && el.getClientRects().length > 0 &&
      getComputedStyle(el).visibility !== "hidden");
  if(!items.length){ e.preventDefault(); return; }
  const first = items[0], last = items[items.length - 1];
  const active = document.activeElement;
  if(e.shiftKey){
    if(active === first || !modal.contains(active)){ e.preventDefault(); last.focus(); }
  }else if(active === last || !modal.contains(active)){ e.preventDefault(); first.focus(); }
}

/* ---------- ТАБЫ ---------- */
function goTab(name){
  if(name !== "audio") clearSleepTimer();
  stopAllSpeech();
  $$("#tabs .tab").forEach(b => {
    const on = b.dataset.tab === name;
    b.classList.toggle("active", on);
    if(on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
  $$("main .panel").forEach(p => p.classList.toggle("active", p.id === "panel-" + name));
  syncWakeLock(name === "audio");            // экран не гаснет во время аудио-сессии
  scrollTopSmooth();
  if(name === "home") renderHome();
  if(name === "course") renderCourse();
  if(name === "audio") renderAudio();
  if(name === "cards") renderCardsStats();
  if(name === "speak") renderSpeak();
  if(name === "dict") renderWords();
}
$$("#tabs .tab").forEach(btn => btn.onclick = () => goTab(btn.dataset.tab));
document.addEventListener("click", e => {
  const g = e.target.closest("[data-goto]");
  if(g) goTab(g.dataset.goto);
});

/* ============================================================
   КУРС (структура SuperChinese: Слова → Грамматика → Диалог → Тест → Речь)
============================================================ */
const STAGES = [
  {id:"vocab",    icon:"book", name:"Слова"},
  {id:"grammar",  icon:"pencil", name:"Грамматика"},
  {id:"dialogue", icon:"message", name:"Диалог"},
  {id:"test",     icon:"clipboard", name:"Тест"},
  {id:"speak",    icon:"mic", name:"Речь"},
];
let cLang = "zh";       // язык курса
let cur = null;         // {lang, uid, stage}

function uStages(lang, uid){ return state.units[lang]?.[uid]?.stages || [false,false,false,false,false]; }
function uState(lang, uid){
  state.units[lang] = state.units[lang] || {};
  if(!state.units[lang][uid]) state.units[lang][uid] = {stages:[false,false,false,false,false], score:0};
  return state.units[lang][uid];
}
function setStage(lang, uid, i, v = true){
  const u = uState(lang, uid);
  u.stages[i] = v; save();
}
function nextLessonRef(lang){
  lang = lang || state.lang;
  for(const u of unitsOf(lang)){
    const st = uStages(lang, u.id);
    const i = st.findIndex(x => !x);
    if(i >= 0) return {lang, uid:u.id, stage:i};
  }
  return null;
}
function findUnit(lang, uid){ return unitsOf(lang).find(u => u.id === uid); }
/* «Продолжить с точного места»: если в незавершённом юните сохранён этап — открываем его */
function resumeRef(lang){
  lang = lang || state.lang;
  const ls = state.lastStage;
  if(ls && ls.lang === lang && ls.uid && Number.isInteger(ls.stage) && ls.stage >= 0 && ls.stage < STAGES.length){
    const ui = unitsOf(lang).findIndex(u => u.id === ls.uid);
    if(ui >= 0 && unitUnlocked(lang, ui) && !uStages(lang, ls.uid).every(Boolean))
      return {lang, uid: ls.uid, stage: ls.stage, saved: true};
  }
  return nextLessonRef(lang);
}
function rememberStage(lang, uid, stage){
  const s = +stage || 0;
  state.lastStage = {lang, uid, stage: s};
  save();
}

/* уровни курса: по 4 юнита — от базы к свободному разговору */
const LEVELS = [
  {t:"База", d:"первые фразы, числа, семья, еда"},
  {t:"Быт и город", d:"транспорт, погода, покупки, планы"},
  {t:"Свободный разговор", d:"здоровье, работа, мнения, просьбы"},
];

function renderCourse(){
  const units = unitsOf(cLang);
  const done = units.filter(u => uStages(cLang, u.id).every(Boolean)).length;
  $("#courseFill").style.width = (done / units.length * 100) + "%";
  $("#courseCaption").textContent = `${done} из ${units.length} юнитов пройдено · урок = 5 этапов с проверкой`;
  const next = resumeRef(cLang);
  const PER = 4;                                    // юнитов в уровне
  let html = "";
  units.forEach((u, ui) => {
    if(ui % PER === 0){
      const li = ui / PER;
      const lv = LEVELS[li] || {t:"", d:""};
      const to = Math.min(ui + PER, units.length);
      const lvDone = units.slice(ui, to).filter(x => uStages(cLang, x.id).every(Boolean)).length;
      html += `<div class="level-head">
        <div class="level-main"><b>Уровень ${li+1}${lv.t ? " · " + lv.t : ""}</b><span>${lv.d}</span></div>
        <span class="level-count">${lvDone}/${to-ui}</span>
      </div>`;
    }
    const st = uStages(cLang, u.id);
    const n = st.filter(Boolean).length;
    const isNext = next && next.lang === cLang && next.uid === u.id;
    const hereStage = (state.lastStage && state.lastStage.lang === cLang &&
      state.lastStage.uid === u.id && !st.every(Boolean)) ? state.lastStage.stage : null;
    const unlocked = unitUnlocked(cLang, ui);
    html += `<div class="unit ${n === STAGES.length ? "done" : ""} ${isNext ? "current" : ""} ${unlocked ? "" : "locked"}" data-uid="${u.id}" data-i="${ui}">
      <div class="unit-n">${unlocked ? u.n : ico("lock")}</div>
      <div class="unit-main">
        <div class="unit-t">${u.title}</div>
        <div class="unit-goal">${u.goal}</div>
        <div class="unit-dots">${st.map(d => `<span class="dot ${d ? "on" : ""}"></span>`).join("")}
          <span class="unit-cap">${n}/${STAGES.length}</span>
          ${hereStage != null ? `<span class="unit-here">${ico("play")}${STAGES[hereStage].name}</span>` : ""}</div>
        <div class="unit-bar" aria-hidden="true"><span style="width:${Math.round(n / STAGES.length * 100)}%"></span></div>
      </div>
      <div class="unit-status">${!unlocked ? "" : n === STAGES.length ? ico("check") : isNext ? ico("play") : ico("chevron-right")}</div>
    </div>`;
  });
  $("#unitsList").innerHTML = html;
  $$("#unitsList .unit").forEach(el => el.onclick = () => {
    const ui = +el.dataset.i;
    if(!unitUnlocked(cLang, ui)){
      const lu = unitsOf(cLang)[ui];
      toast(`Юнит ${lu.n} откроется после прохождения юнита ${lu.n - 1}`);
      return;
    }
    openLesson(cLang, el.dataset.uid);
  });
}
/* юниты открываются по очереди: N+1 — после закрытия всех 5 этапов юнита N */
function unitUnlocked(lang, i){
  if(i <= 0) return true;
  return uStages(lang, unitsOf(lang)[i - 1].id).every(Boolean);
}

$$("#courseLangSeg .seg-btn").forEach(b => b.onclick = () => setLearnLang(b.dataset.lang));

function openLesson(lang, uid, stage){
  const u = findUnit(lang, uid);
  if(!u) return;
  if(stage === undefined){
    const st = uStages(lang, uid);
    const ls = state.lastStage;
    if(ls && ls.lang === lang && ls.uid === uid && Number.isInteger(ls.stage) &&
       ls.stage >= 0 && ls.stage < STAGES.length && !st.every(Boolean)){
      stage = ls.stage;                           // продолжить с точного места
    }else{
      stage = st.findIndex(x => !x);
      if(stage < 0) stage = STAGES.length - 1;
    }
  }
  cur = {lang, uid, stage, xp:0, forceSpeak:false};
  cLang = lang;
  $$("#courseLangSeg .seg-btn").forEach(x => x.classList.toggle("active", x.dataset.lang === lang));
  $("#unitsList").hidden = true;
  $(".course-bar").hidden = true;
  $("#lessonView").hidden = false;
  $("#lessonTitle").textContent = `Юнит ${u.n} · ${u.title} — ${u.goal}`;
  renderStage();
  scrollTopSmooth();
}
function closeLesson(){
  stopAllSpeech();
  cur = null;
  $("#lessonView").hidden = true;
  $("#unitsList").hidden = false;
  $(".course-bar").hidden = false;
  renderCourse();
}
$("#lessonBack").onclick = closeLesson;
$("#stagePrev").onclick = () => { if(cur && cur.stage > 0){ cur.stage--; renderStage(); } };
$("#stageNext").onclick = () => {
  if(!cur) return;
  if(cur.stage < 4){ cur.stage++; renderStage(); }
  else closeLesson();
};

function renderStage(){
  if(!cur) return;
  stopAllSpeech();
  const {lang, uid, stage} = cur;
  const u = findUnit(lang, uid);
  const st = uStages(lang, uid);
  rememberStage(lang, uid, stage);             // точное место для «Продолжить»
  if(stage !== 4) cur.forceSpeak = false;
  if(stage !== 3) cur.forceTest = false;
  if(stage !== 3) quiz = null;                 // ушли с теста — старые таймеры вопроса не должны срабатывать
  $("#lessonStepper").innerHTML = STAGES.map((s,i) => `
    <button class="step ${st[i] ? "done" : ""} ${i === stage ? "active" : ""}" data-i="${i}">
      <span class="step-ic">${ico(s.icon)}</span>
      <span class="step-t">${i+1}. ${s.name}</span>
      <span class="step-chk">${st[i] ? "✓" : ""}</span>
    </button>`).join("");
  $$("#lessonStepper .step").forEach(b => b.onclick = () => {
    cur.stage = +b.dataset.i; cur.forceSpeak = false; renderStage();
  });

  $("#stagePrev").disabled = stage === 0;
  $("#stageNext").textContent = stage < 4 ? "Далее →" : "К юнитам ✓";

  const body = $("#lessonBody");
  // все 5 этапов закрыты → итоговый экран урока
  if(stage === 4 && st.every(Boolean) && !cur.forceSpeak) return renderLessonSummary(body, lang, u);
  if(stage === 0) renderVocabStage(body, lang, u, st[0]);
  else if(stage === 1) renderGrammarStage(body, lang, u, st[1]);
  else if(stage === 2) renderDialogueStage(body, lang, u, st[2]);
  else if(stage === 3) renderTestStage(body, lang, u, st[3] && !cur.forceTest);
  else renderSpeakStage(body, lang, u, st[4], cur.forceSpeak);
  scrollTopSmooth();
}

/* ============================================================
   ПРОВЕРКИ ЭТАПОВ: этап закрывается только реальным упражнением
   (правило 80% — как в Pimsleur/Busuu), а не кнопкой «Готово».
============================================================ */
function lessonXp(n){ if(cur) cur.xp = (cur.xp || 0) + n; addXp(n); }

function stageHead(title, hint, icon){
  return `<div class="stage-head"><h3>${icon ? ico(icon) : ""}${title}</h3><p class="muted">${hint}</p></div>`;
}
function stageDoneBar(i, done, xp){
  if(done) return `<div class="stage-ok">✓ Этап пройден — можно перейти дальше</div>`;
  return `<button class="btn primary stage-done" data-stage="${i}" data-xp="${xp}">Готово ✓ +${xp} XP</button>`;
}
/* Ручной «Готово» — только как запасной вариант, если материала для проверки мало */
function wireStageDone(body, lang, uid){
  const b = body.querySelector(".stage-done");
  if(b) b.onclick = () => {
    setStage(lang, uid, +b.dataset.stage);
    lessonXp(+b.dataset.xp);
    toast(`✓ Этап пройден · +${b.dataset.xp} XP`);
    renderStage();
  };
}
function completeStage(i, xp){
  if(!cur) return;
  const already = uStages(cur.lang, cur.uid)[i];
  const gained = already ? Math.round(xp / 2) : xp;   // повтор этапа — вдвое меньше XP
  setStage(cur.lang, cur.uid, i);
  cur.forceSpeak = false;
  lessonXp(gained);
  toast(already ? `✓ Этап закрыт заново · +${gained} XP` : `✓ Этап пройден · +${gained} XP`);
  renderStage();
}
function repeatBtn(label, fn){
  const b = document.createElement("button");
  b.className = "btn"; b.textContent = label;
  b.style.marginTop = "12px";
  b.onclick = fn;
  return b;
}

/* Общая проверка: вопросы по этапу, гейт ≥80%, при провале — повтор */
function runExam(box, cfg){
  const qs = shuffle(cfg.qs);
  const passPct = cfg.passPct || 80;
  if(!qs.length){                       // мало материала — не блокируем урок
    box.innerHTML = stageDoneBar(cfg.stage, false, cfg.xp);
    wireStageDone(box, cur.lang, cur.uid);
    return;
  }
  let i = 0, ok = 0;
  const draw = () => {
    const q = qs[i];
    box.innerHTML = `
      <div class="quiz-card">
        <div class="stage-head" style="text-align:left;margin-bottom:10px">
          <h3>${cfg.title} · вопрос ${i+1} / ${qs.length}</h3>
          <p class="muted">${cfg.hint}</p>
          <div class="progress-bar"><div class="progress-fill" style="width:${Math.round(i / qs.length * 100)}%"></div></div>
        </div>
        <div class="quiz-prompt ${q.ptl || ""}">${q.prompt}</div>
        <div class="quiz-sub">${q.sub || ""}</div>
        <div class="mc-opts visible">${q.opts.map(o =>
          `<button class="mc-opt" data-o="${esc(o)}">${q.tl ? `<span class="tl ${q.tl}">${o}</span>` : o}</button>`).join("")}</div>
        <div class="quiz-feedback" id="exFb"></div>
      </div>`;
    if(q.say) sched(() => { if(box.isConnected) speak(q.say, cfg.lang); }, 300);
    let locked = false;
    box.querySelectorAll(".mc-opt").forEach(b => b.onclick = () => {
      if(locked) return;
      locked = true;
      const fb = box.querySelector("#exFb");
      box.querySelectorAll(".mc-opt").forEach(x => x.disabled = true);
      const good = norm(b.dataset.o) === norm(q.ans);
      b.classList.add(good ? "right" : "wrong");
      if(!good){
        box.querySelectorAll(".mc-opt").forEach(x => {
          if(norm(x.dataset.o) === norm(q.ans)) x.classList.add("right");
        });
        if(q.say) sched(() => { if(box.isConnected) speak(q.say, cfg.lang); }, 500);
      }else ok++;
      fb.innerHTML = good
        ? `<span class="ok">✓ Верно</span>`
        : `<span class="bad">✗ Правильно: <b data-raw>${q.ans}</b></span>`;
      setTimeout(() => { i++; if(i >= qs.length) finish(); else draw(); }, 1200);
    });
  };
  const finish = () => {
    const pct = Math.round(ok / qs.length * 100);
    if(pct >= passPct){ cfg.onPass(); return; }
    box.innerHTML = `
      <div class="quiz-card">
        <div class="quiz-score bad">${ok}/${qs.length} · ${pct}%</div>
        <p class="muted">Чтобы закрыть этап, нужно ≥${passPct}%. Материал повторён — попробуйте ещё раз.</p>
        <button class="btn primary" id="exRetry" style="margin-top:14px"><svg class="ic"><use href="#i-rotate"/></svg>Повторить проверку</button>
      </div>`;
    box.querySelector("#exRetry").onclick = () => { i = 0; ok = 0; draw(); };
  };
  draw();
}

function uniq(a){ return [...new Set(a)]; }

/* ---- вопросы: слова юнита ---- */
function buildVocabQs(words, lang){
  const pool = wordsOf(lang);
  const distr = (right, key) => uniq(
    shuffle(pool.filter(x => x[key] && norm(x[key]) !== norm(right[key]))).map(x => x[key])
  ).slice(0, 3);
  const ws = shuffle(words);
  const qs = [];
  ws.slice(0, 3).forEach(w => {
    const d = distr(w, "ru");
    if(d.length < 3) return;
    qs.push({prompt: w.w, ptl: lang, sub: lang === "zh" ? w.p : (w.tr || ""), opts: shuffle([w.ru, ...d]), ans: w.ru});
  });
  ws.slice(3, 5).forEach(w => {
    const d = distr(w, "w");
    if(d.length < 3) return;
    qs.push({prompt: w.ru, sub: "выберите на целевом языке", opts: shuffle([w.w, ...d]), ans: w.w, say: w.w, tl: lang});
  });
  return qs;
}

/* ---- вопросы: правила и примеры ---- */
function buildGrammarQs(u, lang){
  const exs = [];
  u.grammar.forEach(g => g.ex.forEach(([t, r]) => { if(t && r) exs.push({t, r}); }));
  const qs = [];
  shuffle(exs).slice(0, 4).forEach(e => {
    const d = uniq(shuffle(exs.filter(x => x.r !== e.r)).map(x => x.r)).slice(0, 3);
    if(d.length < 3) return;
    qs.push({prompt: e.t, ptl: lang, sub: "выберите перевод примера", opts: shuffle([e.r, ...d]), ans: e.r});
  });
  return qs;
}

/* ---- вопросы: понимание диалога ---- */
function buildDialogueQs(u, lang){
  const lines = u.dialogue.map(([t, r]) => ({t, r})).filter(x => x.t && x.r);
  const all = collectPhrases(lang, "all").map(p => ({t: p.t, r: p.ru}));
  const qs = [];
  shuffle(lines).slice(0, 3).forEach(L => {
    const d = uniq(shuffle(all.filter(x => x.t !== L.t)).map(x => x.t)).slice(0, 3);
    if(d.length < 3) return;
    qs.push({prompt: L.r, sub: "выберите реплику на целевом языке", opts: shuffle([L.t, ...d]), ans: L.t, say: L.t, tl: lang});
  });
  const L = shuffle(lines)[0];
  if(L){
    const d = uniq(shuffle(lines.filter(x => x.r !== L.r)).map(x => x.r)).slice(0, 3);
    if(d.length >= 3)
      qs.push({prompt: L.t, ptl: lang, sub: "что это значит?", opts: shuffle([L.r, ...d]), ans: L.r, say: L.t});
  }
  return qs;
}

/* ---- итог урока ---- */
function renderLessonSummary(body, lang, u){
  const units = unitsOf(lang);
  const idx = units.findIndex(x => x.id === u.id);
  const next = units[idx + 1];
  const lt = state.lastTest;
  const ltOk = lt && lt.lang === lang && lt.uid === u.id && Array.isArray(lt.wrong);
  const ltWrong = ltOk ? lt.wrong : [];
  body.innerHTML = `
    <div class="quiz-card">
      <div class="pims-done"><svg class="ic"><use href="#i-check-circle"/></svg>Юнит ${u.n} пройден!</div>
      <div class="quiz-score ok">+${cur.xp || 0} XP за урок</div>
      <p class="muted">Все 5 этапов закрыты: слова · грамматика · диалог · тест · речь.
        Прогресс сохранён на устройстве.</p>
      ${ltWrong.length
        ? `<div class="quiz-review summary-review">
            <div class="review-head">Разбор ошибок <span class="cnt">(${ltWrong.length})</span></div>
            ${quizWrongHtml(ltWrong)}
          </div>`
        : ltOk ? `<p class="quiz-ok-line">Ошибок нет — отличная работа!</p>` : ""}
      <div class="hear-acts" style="margin-top:16px">
        <button class="btn" id="sumRepeat"><svg class="ic"><use href="#i-rotate"/></svg>Повторить речь</button>
        ${ltWrong.length ? `<button class="btn" id="sumRetryTest"><svg class="ic"><use href="#i-rotate"/></svg>Повторить тест</button>` : ""}
        ${next
          ? `<button class="btn primary" id="sumNext">Следующий юнит →</button>`
          : `<button class="btn primary" id="sumDone">К юнитам ✓</button>`}
      </div>
    </div>`;
  const rp = body.querySelector("#sumRepeat");
  if(rp) rp.onclick = () => { cur.forceSpeak = true; cur.stage = 4; renderStage(); };
  const rtest = body.querySelector("#sumRetryTest");
  if(rtest) rtest.onclick = () => { cur.forceTest = true; cur.forceSpeak = false; cur.stage = 3; renderStage(); };
  const nx = body.querySelector("#sumNext");
  if(nx) nx.onclick = () => { cur.xp = 0; openLesson(lang, next.id); };
  const dn = body.querySelector("#sumDone");
  if(dn) dn.onclick = () => { closeLesson(); toast("Курс пройден — закрепляйте речь в аудио и говорении"); };
}

/* ---- Этап 1: Слова — изучение + проверка ≥80% ---- */
function renderVocabStage(body, lang, u, done){
  const list = wordsOf(lang);
  const words = u.vocab.map(w => list.find(x => x.w === w)).filter(Boolean);
  const head = stageHead("Слова юнита",
    "Прослушайте и повторите каждое слово вслух. Дальше — проверка: вспомнили ≥80% слов, этап закрыт.", "book");
  if(done){
    body.innerHTML = head + stageDoneBar(0, true, 0) +
      `<button class="btn" id="vocabRepeat" style="margin-top:12px"><svg class="ic"><use href="#i-rotate"/></svg>Повторить слова</button>`;
    body.querySelector("#vocabRepeat").onclick = () => renderVocabStage(body, lang, u, false);
    return;
  }
  body.innerHTML = head + `
    <div class="words-grid">${words.map(o => {
      const pron = lang === "zh" ? o.p : o.tr;
      return `<div class="word ${lang}">
        <div class="word-top">
          <div><div class="word-main">${o.w}</div><div class="word-pron">${pron || ""}</div></div>
          <button class="speak" data-say="${o.w}"><svg class="ic"><use href="#i-volume"/></svg></button>
        </div>
        <div class="word-ru">${o.ru}</div>
      </div>`;
    }).join("")}</div>
    <div id="examBox"></div>`;
  body.querySelectorAll(".speak").forEach(b => b.onclick = () => speak(b.dataset.say, lang));
  runExam(body.querySelector("#examBox"), {
    stage: 0, xp: 10, lang,
    title: "Проверка слов",
    hint: "Выберите перевод. Нужно ≥80% верных — тогда этап «Слова» закроется автоматически.",
    qs: buildVocabQs(words, lang),
    onPass: () => completeStage(0, 10),
  });
}

/* ---- Этап 2: Грамматика — чтение + проверка примеров ---- */
function renderGrammarStage(body, lang, u, done){
  const head = stageHead("Грамматика",
    "Короткие заметки с примерами. Прочитайте примеры вслух — потом проверка: правильно ли вы поняли примеры.", "pencil");
  if(done){
    body.innerHTML = head + stageDoneBar(1, true, 0) +
      `<button class="btn" id="grRepeat" style="margin-top:12px"><svg class="ic"><use href="#i-rotate"/></svg>Повторить правила</button>`;
    body.querySelector("#grRepeat").onclick = () => renderGrammarStage(body, lang, u, false);
    return;
  }
  body.innerHTML = head +
    u.grammar.map(g => `
      <div class="grammar-note ${lang}">
        <h4>${g.t}</h4>
        <p>${g.note}</p>
        <div class="ex-list">${g.ex.map(([t,r]) => `
          <div class="ex">
            <div class="ex-t ${lang}">${t}</div><div class="ex-r">${r}</div>
            <button class="speak" data-say="${t.replace(/"/g,"&quot;")}"><svg class="ic"><use href="#i-volume"/></svg></button>
          </div>`).join("")}</div>
      </div>`).join("") +
    `<div id="examBox"></div>`;
  body.querySelectorAll(".speak").forEach(b => b.onclick = () => speak(b.dataset.say, lang));
  runExam(body.querySelector("#examBox"), {
    stage: 1, xp: 10, lang,
    title: "Проверка примеров",
    hint: "Прочитайте пример на целевом языке и выберите его перевод. Нужно ≥80%.",
    qs: buildGrammarQs(u, lang),
    onPass: () => completeStage(1, 10),
  });
}

/* ---- Этап 3: Диалог — прослушивание + понимание на слух/чтение ---- */
function renderDialogueStage(body, lang, u, done){
  const head = stageHead("Диалог",
    "Тап по строке — показать перевод. Сначала прослушайте целиком, потом — проверка на понимание.", "message");
  if(done){
    body.innerHTML = head + stageDoneBar(2, true, 0) +
      `<button class="btn" id="dlRepeat" style="margin-top:12px"><svg class="ic"><use href="#i-rotate"/></svg>Повторить диалог</button>`;
    body.querySelector("#dlRepeat").onclick = () => renderDialogueStage(body, lang, u, false);
    return;
  }
  body.innerHTML = head +
    `<div style="margin-bottom:14px"><button class="btn" id="playAll"><svg class="ic"><use href="#i-play"/></svg>Прослушать диалог</button></div>` +
    `<div class="dialogue ${lang}">${u.dialogue.map(([t,r],i) => `
      <div class="dl-line" data-i="${i}">
        <div class="dl-target">${t}</div>
        <div class="dl-ru" hidden>${r}</div>
        <button class="speak" data-say="${t.replace(/"/g,"&quot;")}"><svg class="ic"><use href="#i-volume"/></svg></button>
      </div>`).join("")}</div>
    <div id="examBox"></div>`;
  body.querySelectorAll(".dl-line").forEach(el => el.onclick = e => {
    if(e.target.closest(".speak")) return;
    const ru = el.querySelector(".dl-ru"); ru.hidden = !ru.hidden;
  });
  body.querySelectorAll(".speak").forEach(b => b.onclick = () => speak(b.dataset.say, lang));
  body.querySelector("#playAll").onclick = () => {
    u.dialogue.forEach(([t], i) => sched(() => speak(t, lang), i * 2600));
  };
  runExam(body.querySelector("#examBox"), {
    stage: 2, xp: 15, lang,
    title: "Проверка понимания",
    hint: "Выберите верную реплику / перевод. Нужно ≥80%.",
    qs: buildDialogueQs(u, lang),
    onPass: () => completeStage(2, 15),
  });
}

/* ---- Этап 4: Тест (правило 80%, как в Pimsleur/Busuu) ---- */
let quiz = null, quizTok = 0;
function buildQuiz(lang, u){
  const list = wordsOf(lang);
  const words = u.vocab.map(w => list.find(x => x.w === w)).filter(Boolean);
  if(words.length < 4) return [];
  const pool = list;
  const pickOpts = (right, key) => {
    const others = shuffle(pool.filter(x => x.w !== right.w)).slice(0,3);
    return shuffle([right, ...others]).map(x => x[key]);
  };
  const qs = [];
  // 2× слово → перевод
  for(let k = 0; k < 2; k++){
    const w = words[Math.floor(Math.random()*words.length)];
    qs.push({type:"mc", prompt:w.w, sub: lang==="zh" ? w.p : w.tr || "", opts:pickOpts(w,"ru"), ans:w.ru});
  }
  // 1× перевод → слово
  {
    const w = words[Math.floor(Math.random()*words.length)];
    qs.push({type:"mc", prompt:w.ru, sub:"", opts:pickOpts(w,"w"), ans:w.w, say:w.w});
  }
  // 1× аудио → перевод
  {
    const w = words[Math.floor(Math.random()*words.length)];
    qs.push({type:"audio", prompt:`${ico("volume")} Послушайте и выберите перевод`, sub:"", opts:pickOpts(w,"ru"), ans:w.ru, say:w.w});
  }
  // 1× ввод перевода
  {
    const w = words[Math.floor(Math.random()*words.length)];
    qs.push({type:"input", prompt:w.w, sub: lang==="zh" ? w.p : w.tr || "", ans:w.ru});
  }
  // 1× пиньинь/транслит → слово
  {
    const w = words.find(x => (lang==="zh" ? x.p : x.tr)) || words[0];
    const key = lang === "zh" ? "p" : "tr";
    qs.push({type:"mc", prompt:w[key] || w.ru, sub: lang==="zh" ? "пиньинь" : lang==="en" ? "транскрипция" : "транслит", opts:pickOpts(w,"w"), ans:w.w, say:w.w});
  }
  return shuffle(qs).slice(0,6);
}
function renderTestStage(body, lang, u, done){
  if(done){
    body.innerHTML = stageHead("Тест", "Проверка пройдена: ≥80% верных ответов.", "clipboard") +
      stageDoneBar(3, true, 0) +
      `<button class="btn" id="testAgain" style="margin-top:12px"><svg class="ic"><use href="#i-rotate"/></svg>Пройти тест ещё раз</button>`;
    body.querySelector("#testAgain").onclick = () => renderTestStage(body, lang, u, false);
    return;
  }
  quiz = {lang, uid:u.id, qs:buildQuiz(lang,u), i:0, correct:0, wrong:[], tok:++quizTok};
  if(!quiz.qs.length){
    // мало слов — этап закрывается вручную, чтобы урок не вставал
    body.innerHTML = `<div class="muted">Недостаточно слов для теста.</div>` + stageDoneBar(3, false, 20);
    wireStageDone(body, lang, u.id);
    return;
  }
  drawQuestion(body, done);
}
function drawQuestion(body, done){
  const q = quiz.qs[quiz.i];
  const total = quiz.qs.length;
  const myTok = quiz.tok, myIdx = quiz.i;
  body.innerHTML = `
    <div class="stage-head"><h3>${ico("clipboard")}Тест — вопрос ${quiz.i+1} из ${total}</h3>
      <p class="muted">Нужно ≥80% верных ответов, чтобы закрыть этап.</p>
      <div class="progress-bar"><div class="progress-fill" style="width:${quiz.correct/total*100}%"></div></div></div>
    <div class="quiz-card">
      <div class="quiz-prompt">${q.type === "audio" ? "" : q.prompt}</div>
      <div class="quiz-sub">${q.sub || ""}</div>
      ${q.type === "audio" ? `<button class="btn" id="quizPlay"><svg class="ic"><use href="#i-volume"/></svg>Прослушать</button>` : ""}
      ${(q.type === "mc" || q.type === "audio") ? `<div class="mc-opts visible">${q.opts.map(o =>
        `<button class="mc-opt" data-o="${o.replace(/"/g,"&quot;")}">${o}</button>`).join("")}</div>` : ""}
      ${q.type === "input" ? `<div class="input-row visible">
        <input type="text" id="quizInput" placeholder="Введите перевод…" autocomplete="off">
        <button class="btn primary" id="quizCheck">Проверить</button></div>` : ""}
      <div class="quiz-feedback" id="quizFb"></div>
      <div class="quiz-result" id="quizRes" hidden></div>
    </div>`;
  if(q.type === "audio" && q.say && $("#panel-course").classList.contains("active"))
    sched(() => speak(q.say, lang0()), 250);
  const play = $("#quizPlay"); if(play) play.onclick = () => q.say && speak(q.say, lang0());

  let locked = false; // защита от двойного ответа (двойной клик / Enter)
  const answer = val => {
    if(locked) return;
    locked = true;
    body.querySelectorAll(".mc-opt").forEach(b => b.disabled = true);
    const qiEl = body.querySelector("#quizInput"); if(qiEl) qiEl.disabled = true;
    const qcEl = body.querySelector("#quizCheck"); if(qcEl) qcEl.disabled = true;
    const ok = q.type === "input"
      ? matchesTranslation(val, q.ans)
      : norm(val) === norm(q.ans);
    const fb = $("#quizFb");
    if(ok){
      quiz.correct++;
      fb.innerHTML = `<span class="ok">✓ Верно!</span>`;
    }else{
      const given = String(val == null ? "" : val).trim();
      quiz.wrong.push({
        type: q.type, prompt: q.type === "audio" ? "" : q.prompt, sub: q.sub || "",
        ans: q.ans, say: q.say || "", given,
      });
      fb.innerHTML = `<span class="bad">✗ Неверно. Правильно: <b data-raw>${q.ans}</b></span>`;
    }
    if(q.say && !ok && $("#panel-course").classList.contains("active")) sched(() => speak(q.say, lang0()), 400);
    // переход дальше: таймер не должен «дорисовать» вопрос в другом этапе/новом тесте
    setTimeout(() => {
      if(!quiz || quiz.tok !== myTok || quiz.i !== myIdx || !body.querySelector("#quizRes")) return;
      quiz.i++;
      if(quiz.i >= quiz.qs.length) finishQuiz(body);
      else drawQuestion(body);
    }, 1300);
  };
  body.querySelectorAll(".mc-opt").forEach(b => b.onclick = () => answer(b.dataset.o));
  const qi = $("#quizInput");
  if(qi){
    qi.focus();
    const chk = () => answer(qi.value);
    $("#quizCheck").onclick = chk;
    qi.onkeydown = e => { if(e.key === "Enter" && !e.isComposing && !e.repeat && qi.value.trim()) chk(); };
  }
}
function lang0(){ return quiz ? quiz.lang : "zh"; }
/* список ошибок теста: используется в результате и в итоговом экране урока */
function quizWrongHtml(wrong){
  if(!wrong || !wrong.length) return "";
  return `<div class="review-list">${wrong.map(w => {
    const qText = w.type === "audio" ? (w.say || "") : (w.prompt || w.say || "");
    return `<div class="review-row">
      ${w.type === "audio" ? `<span class="review-tag">Аудио</span>` : ""}
      <span class="review-q" data-raw>${esc(qText)}</span>
      <span class="review-arrow" aria-hidden="true">→</span>
      <span class="review-a" data-raw>${esc(w.ans || "")}</span>
      ${w.given ? `<span class="review-given">ваш ответ: <span data-raw>${esc(w.given)}</span></span>` : ""}
    </div>`;
  }).join("")}</div>`;
}
function finishQuiz(body){
  const total = quiz.qs.length;
  const pct = Math.round(quiz.correct / total * 100);
  const passed = pct >= 80;
  const wrong = (quiz.wrong || []).slice();
  state.lastTest = {lang: quiz.lang, uid: quiz.uid, wrong, total, correct: quiz.correct, pct, passed, at: Date.now()};
  save();
  const fb = $("#quizRes");
  fb.hidden = false;
  fb.innerHTML = `
    <div class="quiz-score ${passed ? "ok" : "bad"}">${quiz.correct}/${total} · ${pct}%</div>
    ${passed
      ? `<p>Отлично! Этап «Тест» закрыт.</p><button class="btn primary" id="quizNext">Дальше →</button>`
      : `<p>Нужно ≥80%. Повторите слова и попробуйте ещё раз.</p><button class="btn" id="quizRetry"><svg class="ic" aria-hidden="true" focusable="false"><use href="#i-rotate"/></svg>Пройти заново</button>`}
    ${wrong.length
      ? `<div class="quiz-review">
          <div class="review-head">Разбор ошибок <span class="cnt">(${wrong.length})</span></div>
          ${quizWrongHtml(wrong)}
        </div>`
      : `<p class="quiz-ok-line">Ошибок нет — отличная работа!</p>`}`;
  lessonXp(quiz.correct * 5);
  if(passed){
    const already = uStages(quiz.lang, quiz.uid)[3];
    setStage(quiz.lang, quiz.uid, 3);
    if(!already){ lessonXp(20); toast("✓ Тест пройден · +20 XP"); }
    else toast("✓ Этап «Тест» уже был пройден");
  }
  const nx = $("#quizNext"); if(nx) nx.onclick = () => { if(cur){ cur.stage = 4; renderStage(); } };
  const rt = $("#quizRetry"); if(rt) rt.onclick = () => renderTestStage(body, quiz.lang, findUnit(quiz.lang, quiz.uid), false);
}

/* ---- Этап 5: Речь (Rocket: запись + проверка произношения) ---- */
function renderSpeakStage(body, lang, u, done, force){
  const phrases = (u.speaking || []).slice();
  const head = stageHead("Речь",
    "Прослушайте реплику и произнесите её вслух. Этап закрывается автоматически после отработки ≥80% реплик.", "mic");
  if(done && !force){
    body.innerHTML = head + stageDoneBar(4, true, 0) +
      `<button class="btn" id="spRepeat" style="margin-top:12px"><svg class="ic"><use href="#i-rotate"/></svg>Повторить речь</button>`;
    const rb = body.querySelector("#spRepeat");
    if(rb) rb.onclick = () => { cur.forceSpeak = true; renderStage(); };
    return;
  }
  if(!phrases.length){
    body.innerHTML = head + stageDoneBar(4, false, 15);
    wireStageDone(body, cur.lang, cur.uid);
    return;
  }
  const srOK = !!SRClass;
  const need = Math.max(1, Math.ceil(phrases.length * 0.8));
  body.innerHTML = head + `
    <div class="pims-top"><span>Отработано: <b id="spCount">0</b> / ${phrases.length}</span>
      <span>нужно ≥ ${need}, чтобы закрыть этап</span></div>
    ${srOK ? "" : `<p class="muted" style="margin-bottom:10px">Распознавание речи недоступно в этом браузере (нужен Chrome/Edge) — повторяйте вслух и отмечайте «✓ Повторил».</p>`}
    <div class="say-list">${phrases.map((p,i) => `
      <div class="say-row" data-i="${i}">
        <div class="say-text ${lang}">${p}</div>
        <div class="say-acts">
          <button class="speak" data-say="${p.replace(/"/g,"&quot;")}"><svg class="ic"><use href="#i-volume"/></svg></button>
          ${srOK ? `<button class="btn say-check"><svg class="ic"><use href="#i-mic"/></svg>Произнести</button>` : ""}
          <button class="btn say-ok">✓ Повторил</button>
          <button class="btn mini rec-inline" title="Записать свою речь"><svg class="ic"><use href="#i-record"/></svg></button>
        </div>
        <div class="say-res"></div>
      </div>`).join("")}</div>`;
  body.querySelectorAll(".speak").forEach(b => b.onclick = () => speak(b.dataset.say, lang));
  body.querySelectorAll(".rec-inline").forEach(b => b.onclick = () => inlineRec(b));

  const doneSet = new Set();
  let finished = false;
  const markDone = i => {
    if(doneSet.has(i)) return;
    doneSet.add(i);
    const row = body.querySelector(`.say-row[data-i="${i}"]`);
    if(row){
      row.classList.add("done");
      const ok = row.querySelector(".say-ok");
      if(ok){ ok.textContent = "✓ Сделано"; ok.disabled = true; }
    }
    const c = body.querySelector("#spCount");
    if(c) c.textContent = doneSet.size;
    if(doneSet.size >= need && !finished){
      finished = true;
      toast(`${doneSet.size}/${phrases.length} отработано — этап закрыт`);
      setTimeout(() => { if(cur) completeStage(4, 15); }, 600);
    }
  };

  body.querySelectorAll(".say-row").forEach(row => {
    const i = +row.dataset.i;
    const text = phrases[i];
    const okBtn = row.querySelector(".say-ok");
    if(okBtn) okBtn.onclick = () => markDone(i);
    const btn = row.querySelector(".say-check");
    if(!btn) return;
    btn.onclick = async () => {
      btn.disabled = true; btn.textContent = "… Слушаю";
      const tr = await recognize(lang);
      btn.disabled = false; btn.innerHTML = ico("mic") + "Произнести";
      const res = row.querySelector(".say-res");
      if(tr == null){
        res.innerHTML = `<span class="muted">Распознавание недоступно — просто произнесите реплику и нажмите «✓ Повторил».</span>`;
      }else{
        const s = similarity(tr, text);
        res.innerHTML = `<span class="${s >= 60 ? "ok" : "bad"}">Распознано: «${esc(tr)}» — совпадение ${s}% ${s >= 60 ? "✓" : ico("rotate")}</span>`;
        lessonXp(3);
        if(s >= 60) markDone(i);   // произнесено верно ≥60% — реплика засчитана
      }
    };
  });
}

/* ============================================================
   АУДИО: Pimsleur «Прогноз» · Glossika «Пары» и «Тренировка»
============================================================ */
let aLang = "zh", aMode = "pimsleur", aUnit = "all";
let pQueue = [], pCur = null, pStats = null, pKey = "";
let tSession = null, tKey = "";
let eKey = "", eSeen = new Set(), eDone = new Set();

function collectPhrases(lang, unitId){
  const list = unitsOf(lang);
  const units = unitId === "all" ? list : list.filter(u => u.id === unitId);
  const out = [];
  units.forEach(u => u.phrases.forEach(p => out.push({ru:p[0], t:p[1], uid:u.id})));
  return out;
}
function fillAudioUnitSelect(){
  $("#audioUnit").innerHTML = `<option value="all">Все юниты</option>` +
    unitsOf(aLang).map(u => `<option value="${u.id}">Юнит ${u.n}: ${u.title}</option>`).join("");
  $("#audioUnit").value = aUnit;
}
$$("#audioLangSeg .seg-btn").forEach(b => b.onclick = () => setLearnLang(b.dataset.lang));
$$("#audioModeSeg .seg-btn").forEach(b => b.onclick = () => {
  $$("#audioModeSeg .seg-btn").forEach(x => x.classList.remove("active"));
  b.classList.add("active"); aMode = b.dataset.mode; renderAudio();
});
$("#audioUnit").onchange = e => { aUnit = e.target.value; renderAudio(); };
$("#autoSpeakA").onchange = e => { state.autoSpeakA = e.target.checked; save(); };

/* скорость речи: сегмент на вкладке «Аудио» синхронен с настройками */
function syncRateUi(){
  $$("#audioRateSeg .seg-btn").forEach(b => {
    const on = Math.abs((+b.dataset.rate) - (+state.rate)) < 0.001;
    b.classList.toggle("active", on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
  });
  const rs = $("#rateSel");
  if(rs) rs.value = String(state.rate);
}
function setRate(v){
  state.rate = +v || 0.9; save(); syncRateUi();
  toast(`Скорость речи: ${state.rate}×`);
}
$$("#audioRateSeg .seg-btn").forEach(b => b.onclick = () => setRate(b.dataset.rate));

/* Таймер сна: останавливает звук через 5 / 15 / 30 минут */
let sleepTimer = null, sleepEnd = 0, sleepMinutes = 0;
function fmtSleepLeft(ms){
  const total = Math.max(0, Math.ceil(ms / 1000));
  return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
}
function syncSleepUi(){
  $$("#sleepSeg .seg-btn").forEach(b => {
    const on = (+b.dataset.sleep || 0) === sleepMinutes;
    b.classList.toggle("active", on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
  });
  const left = $("#sleepLeft");
  if(!left) return;
  if(sleepMinutes > 0 && sleepEnd){
    left.hidden = false;
    const c = $("#sleepClock");
    if(c) c.textContent = fmtSleepLeft(sleepEnd - Date.now());
  }else{
    left.hidden = true;
  }
}
function clearSleepTimer(){
  if(sleepTimer){ clearInterval(sleepTimer); sleepTimer = null; }
  sleepEnd = 0; sleepMinutes = 0;
  syncSleepUi();
}
function expireSleepTimer(){
  clearSleepTimer();
  stopAllSpeech();
  toast("Таймер сна: звук остановлен");
}
function tickSleep(){
  if(!sleepEnd || sleepMinutes <= 0) return;
  const rem = sleepEnd - Date.now();
  if(rem <= 0){ expireSleepTimer(); return; }
  const c = $("#sleepClock");
  if(c) c.textContent = fmtSleepLeft(rem);
  const left = $("#sleepLeft");
  if(left) left.hidden = false;
}
function setSleepTimer(mins){
  mins = Math.max(0, +mins || 0);
  if(sleepTimer){ clearInterval(sleepTimer); sleepTimer = null; }
  sleepEnd = 0; sleepMinutes = mins;
  if(mins <= 0){ syncSleepUi(); return; }
  sleepEnd = Date.now() + mins * 60000;
  syncSleepUi();
  sleepTimer = setInterval(tickSleep, 1000);
}
$$("#sleepSeg .seg-btn").forEach(b => b.onclick = () => setSleepTimer(b.dataset.sleep));

/* Wake Lock: не даём экрану гаснуть, пока открыта вкладка «Аудио» */
let wakeLock = null;
async function syncWakeLock(on){
  try{
    if(on && "wakeLock" in navigator && document.visibilityState === "visible"){
      if(!wakeLock || wakeLock.released){
        wakeLock = await navigator.wakeLock.request("screen");
        if(wakeLock) wakeLock.addEventListener("release", () => { wakeLock = null; });
      }
    }else if(wakeLock){
      const w = wakeLock; wakeLock = null;
      try{ await w.release(); }catch(e){}
    }
  }catch(e){ wakeLock = null; }
}
document.addEventListener("visibilitychange", () => {
  const onAudio = !!($("#panel-audio") && $("#panel-audio").classList.contains("active"));
  syncWakeLock(onAudio && document.visibilityState === "visible");
});

function renderAudio(){
  stopAllSpeech();
  $("#autoSpeakA").checked = state.autoSpeakA;
  syncRateUi();
  syncSleepUi();
  fillAudioUnitSelect();
  const hints = {
    pimsleur: "Интервальное повторение: русская фраза → пауза — произнесите вслух → показ ответа → повтор через растущие интервалы внутри сессии.",
    explore: "Слушайте пары «русский → целевой» для распознавания на слух. Тап — озвучка.",
    train: "5 фраз × 5 повторов — вспоминайте до показа; 5-й повтор — диктовка на слух.",
  };
  $("#audioHint").textContent = hints[aMode];
  const area = $("#audioArea");
  if(aMode === "pimsleur") startPimsleur(area);
  else if(aMode === "explore") renderExplore(area);
  else startTrain(area);
}

/* ---- Pimsleur: Graduated Interval Recall ---- */
function startPimsleur(area, force){
  area = area || $("#audioArea");
  const key = contentKey(aLang) + "|" + aUnit;
  // возврат на вкладку «Аудио» — продолжаем незаконченную сессию, а не начинаем заново
  if(!force && pKey === key && pStats && !pStats.finished && pCur){
    area.innerHTML = `<div class="card" id="pimsCard"></div>`;
    pDraw();
    return;
  }
  stopAllSpeech();
  let ph = collectPhrases(aLang, aUnit);
  if(aUnit === "all") ph = shuffle(ph).slice(0, 20);
  pQueue = shuffle(ph).map(x => ({...x, iv:1, cnt:0}));
  pStats = {reps:0, shown:0, total:pQueue.length, done:0, finished:false};
  pKey = key; pCur = null;
  area.innerHTML = `<div class="card" id="pimsCard"></div>`;
  pNext();
}
function pNext(){
  const card = $("#pimsCard");
  if(!pQueue.length){
    if(pStats && !pStats.finished){          // XP выдаём ровно один раз за сессию
      pStats.finished = true; pCur = null;
      pStats.done = pStats.total;
      addXp(Math.min(30, pStats.reps * 2));
    }
    if(!card || !pStats) return;
    const rate = pStats.shown ? Math.round(pStats.reps / pStats.shown * 10) / 10 : 0;
    card.innerHTML = `
      <div class="pims-done"><svg class="ic"><use href="#i-check-circle"/></svg>Сессия завершена</div>
      <div class="aud-progress" role="progressbar" aria-label="Прогресс сессии" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100"><span style="width:100%"></span></div>
      <div class="pims-stats">Фраз показано: <b>${pStats.shown}</b> · повторов: <b>${pStats.reps}</b> · интервалов на фразу: <b>${rate}</b></div>
      <p class="muted">Правило 80%: если «знали» ≥80% фраз — сессия успешна, завтра следующая.</p>
      <button class="btn primary" id="pimsAgain"><svg class="ic"><use href="#i-rotate"/></svg>Ещё раз</button>`;
    card.querySelector("#pimsAgain").onclick = () => startPimsleur($("#audioArea"), true);
    return;
  }
  pCur = pQueue.shift();
  pStats.shown++;
  pDraw();
}
function pDraw(){
  const card = $("#pimsCard");
  if(!card || !pCur) return;
  const cur = pCur;
  const pct = pStats.total ? Math.min(100, Math.round(pStats.done / pStats.total * 100)) : 0;
  card.innerHTML = `
    <div class="pims-top">
      <span>Фраза ${pStats.shown} / ~${pStats.total}</span>
      <span>Повторов: ${pStats.reps}</span>
      <button class="btn mini aud-restart" id="pimsRestart" type="button">${ico("rotate", "ic-sm")}Заново</button>
    </div>
    <div class="aud-progress" role="progressbar" aria-label="Прогресс сессии" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div>
    <div class="pims-prompt">${cur.ru}</div>
    <div class="pims-timer" id="pimsTimer">5</div>
    <p class="muted">Произнесите перевод вслух, потом нажмите «Показать».</p>
    <button class="btn primary" id="pimsReveal">Показать ответ</button>
    <div class="pims-answer" id="pimsAnswer" hidden>
      <div class="pims-target ${aLang}">${cur.t}</div>
      <button class="speak big" id="pimsSay"><svg class="ic"><use href="#i-volume"/></svg></button>
      <div class="pims-grades">
        <button class="btn grade again" data-g="0">Не знал</button>
        <button class="btn grade hard" data-g="1">Почти</button>
        <button class="btn grade good" data-g="2">Знал</button>
      </div>
    </div>`;
  let left = 5;
  const tmEl = card.querySelector("#pimsTimer"); // свой элемент в замыкании — не трогаем чужой таймер
  const tm = setInterval(() => {
    left--;
    if(!tmEl.isConnected){ clearInterval(tm); return; }
    if(left <= 0){ clearInterval(tm); tmEl.remove(); }
    else tmEl.textContent = left;
  }, 1000);
  card.querySelector("#pimsReveal").onclick = () => {
    clearInterval(tm);
    tmEl.remove();
    card.querySelector("#pimsReveal").hidden = true;
    card.querySelector("#pimsAnswer").hidden = false;
    if(state.autoSpeakA) sched(() => speak(cur.t, aLang), 200);
  };
  card.querySelector("#pimsSay").onclick = () => speak(cur.t, aLang);
  card.querySelector("#pimsRestart").onclick = () => startPimsleur($("#audioArea"), true);
  card.querySelectorAll("#pimsAnswer .grade").forEach(b => b.onclick = () => pGrade(+b.dataset.g));
}
function pGrade(g){
  if(!pCur || !pStats) return;
  pStats.reps++;
  const item = pCur;
  if(g === 2){                 // знал: интервал растёт (GIR)
    item.cnt++; item.iv *= 2;
    if(item.iv > 16){ pStats.done++; pNext(); return; }   // фраза выучена в этой сессии
  }else if(g === 1){           // почти: повтор скоро
    item.iv = Math.max(2, item.iv);
  }else{                       // не знал: немедленно через 1 позицию
    item.iv = 1; item.cnt = 0;
  }
  const pos = Math.min(pQueue.length, item.iv);
  pQueue.splice(pos, 0, item);
  pNext();
}

/* ---- Glossika Explore: пары ---- */
function renderExplore(area){
  const ph = collectPhrases(aLang, aUnit);
  const tl = contentTl(aLang) || "ru";            // язык перевода-глоссы (ru/en/zh)
  const glossTag = tl === "en" ? "EN" : tl === "zh" ? "中文" : "RU";
  const glossTitle = tl === "en" ? "in English" : tl === "zh" ? "中文" : "по-русски";
  const key = contentKey(aLang) + "|" + aUnit;
  if(eKey !== key){ eKey = key; eSeen = new Set(); }   // отметки «прослушано» переживают переключения
  const done = eDone.has(key);
  const pct = ph.length ? Math.round(eSeen.size / ph.length * 100) : 0;
  area.innerHTML = `
    <div class="card">
      <div class="exp-head"><span id="expCount">${eSeen.size} / ${ph.length} прослушано</span>
        <div class="exp-acts">
          <button class="btn mini" id="expRestart" type="button">${ico("rotate", "ic-sm")}Заново</button>
          <button class="btn primary" id="expDone" ${done ? "disabled" : ""}>${done ? "✓ Готово" : "Готово (+10 XP)"}</button>
        </div></div>
      <div class="aud-progress" role="progressbar" aria-label="Прогресс сессии" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span id="expFill" style="width:${pct}%"></span></div>
      <div class="exp-list">${ph.map((p,i) => `
        <div class="exp-row ${eSeen.has(i) ? "seen" : ""}" data-i="${i}">
          <div class="exp-ru">${p.ru}</div>
          <div class="exp-t ${aLang}">${p.t}</div>
          <button class="speak" data-say="${p.t.replace(/"/g,"&quot;")}"><svg class="ic"><use href="#i-volume"/></svg></button>
          <button class="speak" data-say="${p.ru.replace(/"/g,"&quot;")}" data-gloss="${tl}" title="${glossTitle}">${glossTag}</button>
        </div>`).join("")}</div>
    </div>`;
  area.querySelectorAll(".exp-row").forEach(row => row.onclick = e => {
    const b = e.target.closest(".speak");
    if(b){ speak(b.dataset.say, b.dataset.gloss || aLang); return; }
    const i = +row.dataset.i;
    if(!eSeen.has(i)){
      eSeen.add(i); row.classList.add("seen");
      const pct = ph.length ? Math.round(eSeen.size / ph.length * 100) : 0;
      $("#expCount").textContent = `${eSeen.size} / ${ph.length} прослушано`;
      const fill = area.querySelector("#expFill");
      if(fill) fill.style.width = pct + "%";
      const bar = area.querySelector(".aud-progress");
      if(bar) bar.setAttribute("aria-valuenow", pct);
    }
    const p = ph[i];
    if(state.autoSpeakA) speak(p.t, aLang);
  });
  area.querySelector("#expRestart").onclick = () => {
    stopAllSpeech();
    eSeen = new Set();
    renderExplore(area);
    toast("Сессия начата заново");
  };
  $("#expDone").onclick = () => {
    if(eDone.has(key)) return;
    eDone.add(key);
    addXp(10); toast("+10 XP");
    const b = $("#expDone"); b.disabled = true; b.textContent = "✓ Готово";
  };
}

/* ---- Glossika Train: 5 фраз × 5 репов + диктовка ---- */
function startTrain(area, force){
  area = area || $("#audioArea");
  const key = contentKey(aLang) + "|" + aUnit;
  // возврат на вкладку — продолжаем незаконченную тренировку
  if(!force && key === tKey && tSession && !tSession.finished && tSession.i < tSession.q.length){
    area.innerHTML = `<div class="card" id="trainCard"></div>`;
    tNext(true);
    return;
  }
  stopAllSpeech();
  const all = collectPhrases(aLang, aUnit);
  const now = Date.now();
  const srs = state.audioSrs[aLang] || {};
  const due = all.filter(p => srs[p.t] && srs[p.t].due <= now);
  const fresh = all.filter(p => !srs[p.t]);
  const picked = [...shuffle(due).slice(0,2), ...shuffle(fresh)].slice(0,5);
  if(!picked.length){ area.innerHTML = `<div class="card muted">Нет фраз для тренировки — они уже повторены сегодня, загляните позже.</div>`; return; }
  // очередь: 5 репов на каждую фразу, фразы чередуются (интервальное повторение)
  const q = [];
  for(let r = 1; r <= 5; r++) shuffle(picked).forEach((p, k) => q.push({p, r}));
  tSession = {q, i:0, right:0, dictRight:0, dictTotal:0, picked, lang:aLang, finished:false};
  tKey = key;
  area.innerHTML = `<div class="card" id="trainCard"></div>`;
  tNext();
}
function tNext(resume){
  const card = $("#trainCard");
  const s = tSession;
  if(!s) return;
  if(s.i >= s.q.length){
    if(!s.finished){                     // XP и SRS — ровно один раз за тренировку
      s.finished = true;
      addXp(Math.min(30, s.right));
      const srs = state.audioSrs[s.lang] = state.audioSrs[s.lang] || {};
      s.picked.forEach(p => {
        const c = srs[p.t] || {s:0, e:2.5, due:0};
        c.s = Math.min(500, c.s + 100);
        c.due = Date.now() + Math.max(0.05, c.s/100) * 86400000;
        srs[p.t] = c;
      });
      save();
    }
    if(!card) return;
    const pct = s.dictTotal ? Math.round(s.dictRight / s.dictTotal * 100) : 100;
    card.innerHTML = `
      <div class="pims-done"><svg class="ic"><use href="#i-check-circle"/></svg>Тренировка завершена</div>
      <div class="aud-progress" role="progressbar" aria-label="Прогресс сессии" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100"><span style="width:100%"></span></div>
      <div class="pims-stats">Повторов пройдено: <b>${s.right}/${s.q.length}</b> · диктовка: ${pct >= 80 ? "отлично" : pct >= 60 ? "неплохо" : "повторите"}</div>
      <button class="btn primary" id="trainAgain"><svg class="ic"><use href="#i-rotate"/></svg>Ещё раз</button>`;
    card.querySelector("#trainAgain").onclick = () => startTrain($("#audioArea"), true);
    return;
  }
  if(!card) return;
  const {p, r} = s.q[s.i];
  const lastRep = r === 5;
  const prog = s.q.length ? Math.round(s.i / s.q.length * 100) : 0;
  card.innerHTML = `
    <div class="pims-top">
      <span>Фраза ${Math.min(Math.ceil((s.i+1)/5),5)} / 5</span>
      <span>Повтор ${r} / 5</span>
      <button class="btn mini aud-restart" id="trainRestart" type="button">${ico("rotate", "ic-sm")}Заново</button>
    </div>
    <div class="aud-progress" role="progressbar" aria-label="Прогресс сессии" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${prog}"><span style="width:${prog}%"></span></div>
    <div class="pims-prompt">${p.ru}</div>
    ${lastRep ? `<p class="muted">5-й повтор — диктовка: слушайте и выберите перевод.</p>
      <button class="btn" id="trPlay"><svg class="ic"><use href="#i-volume"/></svg>Слушать</button>
      <div class="mc-opts visible" id="trOpts"></div>`
    : `<p class="muted">Вспомните и произнесите фразу, потом — «Показать».</p>
      <button class="btn primary" id="trReveal">Показать</button>
      <div class="pims-answer" id="trAnswer" hidden>
        <div class="pims-target ${aLang}">${p.t}</div>
        <button class="speak big" id="trSay"><svg class="ic"><use href="#i-volume"/></svg></button>
        <button class="btn primary" id="trNext">Далее →</button>
      </div>`}`;
  card.querySelector("#trainRestart").onclick = () => startTrain($("#audioArea"), true);
  if(lastRep){
    const opts = shuffle([p.ru, ...shuffle(collectPhrases(aLang,"all").filter(x => x.t !== p.t)).slice(0,3).map(x => x.ru)]);
    const ob = card.querySelector("#trOpts");
    ob.innerHTML = opts.map(o => `<button class="mc-opt" data-o="${o.replace(/"/g,"&quot;")}">${o}</button>`).join("");
    const play = () => speak(p.t, s.lang);
    card.querySelector("#trPlay").onclick = play;
    if(!resume) sched(play, 300);         // при возврате на вкладку не перезапускаем аудио
    ob.querySelectorAll(".mc-opt").forEach(b => b.onclick = () => {
      if(ob.dataset.lock) return;         // защита от двойного тапа
      ob.dataset.lock = "1";
      s.dictTotal++;
      if(norm(b.dataset.o) === norm(p.ru)){ s.dictRight++; b.classList.add("right"); }
      else{ b.classList.add("wrong"); ob.querySelectorAll(".mc-opt").forEach(x => { if(norm(x.dataset.o) === norm(p.ru)) x.classList.add("right"); }); }
      s.i++; sched(() => tNext(), 900);
    });
  }else{
    card.querySelector("#trReveal").onclick = () => {
      card.querySelector("#trReveal").hidden = true;
      card.querySelector("#trAnswer").hidden = false;
      if(state.autoSpeakA) sched(() => speak(p.t, s.lang), 200);
    };
    card.querySelector("#trSay").onclick = () => speak(p.t, s.lang);
    card.querySelector("#trNext").onclick = () => { s.right++; s.i++; tNext(); };
  }
}

/* ============================================================
   КАРТОЧКИ: Pleco-SRS (score/easiness, интервал = score/100 дней)
============================================================ */
let cLangC = "zh", queue = [], idx = 0, sessionLen = 10, quizMcOpts = [];

function cardKey(lang, w){ return w; }
function srsGet(lang, w){ return state.srs[lang]?.[cardKey(lang,w)]; }
function srsPut(lang, w, card){ state.srs[lang] = state.srs[lang] || {}; state.srs[lang][cardKey(lang,w)] = card; }

function dueCards(lang, theme){
  const list = wordsOf(lang);
  const now = Date.now();
  const due = [], fresh = [];
  list.forEach(w => {
    if(theme && w.t !== theme) return;
    const c = srsGet(lang, w.w);
    if(!c) fresh.push(w);
    else if(c.due <= now) due.push(w);
  });
  return {due, fresh};
}
function mistakeCards(lang, theme){
  const out = [];
  wordsOf(lang).forEach(w => {
    if(theme && w.t !== theme) return;
    const c = srsGet(lang, w.w);
    if(c && (+c.lapses || 0) > 0) out.push(w);
  });
  return out;
}
function themeCounts(lang){
  const counts = {};
  wordsOf(lang).forEach(w => { counts[w.t] = (counts[w.t] || 0) + 1; });
  return counts;
}
function fillCardThemes(){
  const sel = $("#cardTheme");
  if(!sel) return;
  const cur = state.cardTheme || "";
  const counts = themeCounts(cLangC);
  sel.innerHTML = `<option value="">Все темы (${wordsOf(cLangC).length})</option>` +
    wThemes.filter(t => wThemeName[cLangC] && wThemeName[cLangC][t])
      .map(t => `<option value="${t}">${wThemeName[cLangC][t]} (${counts[t] || 0})</option>`).join("");
  const valid = wThemes.includes(cur) ? cur : "";
  if(valid !== cur){ state.cardTheme = valid; save(); }
  sel.value = valid;
}
function syncCardSetup(){
  $$("#cardDeckSeg .seg-btn").forEach(x => x.classList.toggle("active", x.dataset.deck === (state.cardDeck || "all")));
  $$("#cardSizeSeg .seg-btn").forEach(x => x.classList.toggle("active", +x.dataset.size === (+state.cardSize || 10)));
  const ct = $("#cardTheme");
  if(ct) ct.value = wThemes.includes(state.cardTheme) ? state.cardTheme : "";
}
function cardCandidates(){
  const {due, fresh} = dueCards(cLangC, state.cardTheme || "");
  const mistakes = mistakeCards(cLangC, state.cardTheme || "");
  const deck = state.cardDeck || "all";
  const size = +state.cardSize || 10;
  const pool = deck === "due" ? shuffle(due)
    : deck === "new" ? shuffle(fresh)
    : deck === "mistakes" ? shuffle(mistakes)
    : [...shuffle(due), ...shuffle(fresh)];
  return {due, fresh, mistakes, pool, size, deck};
}
function renderCardsStats(){
  const {due, fresh, mistakes, pool, size} = cardCandidates();
  const total = wordsOf(cLangC).length;
  const inSrs = Object.keys(state.srs[cLangC] || {}).length;
  $("#cardsStats").textContent =
    `В словаре: ${total} · в колоде SRS: ${inSrs} · ждут повторения: ${due.length} · новых: ${fresh.length} · ошибок: ${mistakes.length}`;
  const cnt = $("#startCount");
  if(cnt) cnt.textContent = "(" + Math.min(size, pool.length) + ")";
  const sb = $("#startSession");
  if(sb) sb.disabled = !pool.length;
  renderForecast();
}

/* ---------- прогноз SRS на 7 дней ---------- */
function srsForecast(lang, theme){
  const d0 = new Date(); d0.setHours(0,0,0,0);
  const start = d0.getTime();
  const list = wordsOf(lang);
  const allowed = theme
    ? new Set(list.filter(w => w.t === theme).map(w => w.w))
    : new Set(list.map(w => w.w));
  const cards = state.srs[lang] || {};
  const counts = [0,0,0,0,0,0,0];
  Object.keys(cards).forEach(k => {
    if(!allowed.has(k)) return;
    const c = cards[k];
    if(!c) return;
    const day = Math.max(0, Math.floor(((+(c.due) || 0) - start) / 86400000));
    if(day < 7) counts[day]++;
  });
  return counts;
}
function forecastLocale(){
  const ui = (typeof getUiLang === "function") ? getUiLang() : "ru";
  return ui === "zh" ? "zh-CN" : ui === "en" ? "en-US" : "ru-RU";
}
function forecastDayLabels(){
  const locale = forecastLocale();
  const d0 = new Date(); d0.setHours(0,0,0,0);
  return Array.from({length:7}, (_, i) => {
    if(i === 0) return (typeof window.t === "function") ? window.t("Сегодня") : "Сегодня";
    try{ return new Date(d0.getTime() + i * 86400000).toLocaleDateString(locale, {weekday:"short"}); }
    catch(e){ return String(i); }
  });
}
function renderForecast(){
  const bars = $("#srsBars");
  if(!bars) return;
  const counts = srsForecast(cLangC, state.cardTheme || "");
  const max = Math.max(1, ...counts);
  const labels = forecastDayLabels();
  bars.innerHTML = counts.map((n, i) => {
    const h = n ? Math.max(8, Math.round(n / max * 100)) : 0;
    const label = esc(labels[i]);
    return `<div class="fc-col${i === 0 ? " today" : ""}" aria-label="${label}: ${n}">` +
      `<span class="fc-count${n ? "" : " zero"}">${n}</span>` +
      `<span class="fc-track"><span class="fc-bar" style="height:${h}%"></span></span>` +
      `<span class="fc-day">${label}</span></div>`;
  }).join("");
  const scEl = $("#srsCount");
  if(scEl) scEl.textContent = String(currentStreak());
}

let srsUndo = [], srsStats = null;

function persistCardSession(){
  if(!queue.length || !srsStats || idx >= queue.length) return;
  state.cardSession = {
    lang: cLangC,
    words: queue.map(w => w.w),
    idx,
    stats: {
      again: srsStats.again || 0,
      hard: srsStats.hard || 0,
      good: srsStats.good || 0,
      easy: srsStats.easy || 0,
      log: (srsStats.log || []).map(x => ({w: x.w, g: x.g})),
    },
  };
  save();
}
function restoreCardSession(){
  const cs = state.cardSession;
  if(!cs || typeof cs !== "object") return false;
  if(cs.lang !== cLangC || !Array.isArray(cs.words) || !Number.isInteger(cs.idx)){
    state.cardSession = null; save(); return false;
  }
  const byW = new Map(wordsOf(cLangC).map(w => [w.w, w]));
  const savedQueue = cs.words.map(k => byW.get(k)).filter(Boolean);
  if(!savedQueue.length || cs.idx < 0 || cs.idx >= savedQueue.length){
    state.cardSession = null; save(); return false;
  }
  queue = savedQueue;
  idx = cs.idx;
  const st = cs.stats || {};
  srsStats = {
    again: Math.max(0, +st.again || 0),
    hard: Math.max(0, +st.hard || 0),
    good: Math.max(0, +st.good || 0),
    easy: Math.max(0, +st.easy || 0),
    log: Array.isArray(st.log)
      ? st.log.filter(x => x && byW.has(x.w)).map(x => ({w: x.w, g: +x.g || 0}))
      : [],
  };
  srsUndo = [];
  gradeLock = false;
  $("#flashSummary").hidden = true;
  $("#flashSummary").innerHTML = "";
  $("#flashcard").hidden = false;
  $("#flashHint").hidden = false;
  $("#flashWrap").hidden = false;
  showCard(true);
  toast("Сессия карточек восстановлена");
  return true;
}

function startSession(customWords){
  let picked;
  if(Array.isArray(customWords)){
    picked = customWords.slice();
  }else{
    const {pool, size} = cardCandidates();
    picked = pool.slice(0, size);
  }
  if(!picked.length){
    toast("Колода пуста");
    renderCardsStats();
    return;
  }
  queue = picked; idx = 0;
  gradeLock = false;
  srsUndo = [];
  srsStats = {again:0, hard:0, good:0, easy:0, log:[]};
  $("#flashSummary").hidden = true; $("#flashSummary").innerHTML = "";
  $("#flashcard").hidden = false;
  $("#flashHint").hidden = false;
  $("#flashBtns").hidden = true;
  $("#flashWrap").hidden = false;
  persistCardSession();
  showCard();
}
$("#startSession").onclick = () => startSession();
$$("#cardDeckSeg .seg-btn").forEach(b => b.onclick = () => {
  $$("#cardDeckSeg .seg-btn").forEach(x => x.classList.remove("active"));
  b.classList.add("active"); state.cardDeck = b.dataset.deck; save(); renderCardsStats();
});
$$("#cardSizeSeg .seg-btn").forEach(b => b.onclick = () => {
  $$("#cardSizeSeg .seg-btn").forEach(x => x.classList.remove("active"));
  b.classList.add("active"); state.cardSize = +b.dataset.size; save(); renderCardsStats();
});
$("#cardTheme").onchange = e => { state.cardTheme = e.target.value; save(); renderCardsStats(); };
$$("#cardLangSeg .seg-btn").forEach(b => b.onclick = () => setLearnLang(b.dataset.lang));
$$("#cardShowSeg .seg-btn").forEach(b => b.onclick = () => {
  $$("#cardShowSeg .seg-btn").forEach(x => x.classList.remove("active"));
  b.classList.add("active"); state.cardShow = b.dataset.show; save();
  if(!$("#flashWrap").hidden && idx < queue.length && $("#flashSummary").hidden) showCard();
});
$$("#cardTestSeg .seg-btn").forEach(b => b.onclick = () => {
  $$("#cardTestSeg .seg-btn").forEach(x => x.classList.remove("active"));
  b.classList.add("active"); state.cardTest = b.dataset.test; save();
  if(!$("#flashWrap").hidden && idx < queue.length && $("#flashSummary").hidden) showCard();
});
$("#autoSpeak").onchange = e => { state.autoSpeak = e.target.checked; save(); };

function frontHtml(w, lang, mode){
  const pron = lang === "zh" ? w.p : w.tr;
  if(mode === "w")   return `<div class="flash-big ${lang}">${w.w}</div>`;
  if(mode === "wp")  return `<div class="flash-big ${lang}">${w.w}</div><div class="flash-pron">${pron||""}</div>`;
  if(mode === "p")   return `<div class="flash-pron big">${pron||w.w}</div>`;
  return `<div class="flash-pron big">${pron||w.w}</div><button class="speak" style="margin-top:12px"><svg class="ic"><use href="#i-volume"/></svg></button>`;
}
function backHtml(w, lang){
  const pron = lang === "zh" ? w.p : w.tr;
  return `<div class="flash-big ${lang}">${w.w}</div><div class="flash-pron">${pron||""}</div>
    <div class="flash-ru">${w.ru}</div><button class="speak" style="margin-top:10px"><svg class="ic"><use href="#i-volume"/></svg></button>`;
}

function showCard(silent){
  const w = queue[idx];
  if(!w) return;
  const lang = cLangC;
  const card = srsGet(lang, w.w);
  $("#flashProgress").textContent = `${idx+1} / ${queue.length}`;
  const bar = $("#flashBarFill");
  if(bar) bar.style.width = Math.round(idx / queue.length * 100) + "%";
  const ubtn = $("#flashUndo");
  if(ubtn) ubtn.hidden = !srsUndo.length;
  $("#flashBox").textContent = card
    ? `score ${card.s} · ease ${card.e.toFixed(2)} · через ${Math.max(0, Math.round((card.due - Date.now())/86400000))} д`
      + ((+card.lapses || 0) > 0 ? ` · ошибок: ${card.lapses}` : "")
    : "новое слово";
  $("#flashcard").classList.remove("flipped");
  $("#flashBtns").hidden = true;
  $("#mcOpts").hidden = true; $("#mcOpts").classList.remove("visible");
  $("#mcOpts").removeAttribute("data-lock");
  $("#inputRow").hidden = true; $("#inputRow").classList.remove("visible");
  $("#flashHint").textContent = "Тап — перевернуть · свайп ←/→ — оценка";

  const test = state.cardTest;
  if(test === "self"){
    $("#flashFront").innerHTML = frontHtml(w, lang, state.cardShow);
    $("#flashBack").innerHTML = backHtml(w, lang);
    $("#flashHint").textContent = "Тап — перевернуть · потом оцените · свайп ←/→ — оценка";
  }else if(test === "mc"){
    $("#flashFront").innerHTML = frontHtml(w, lang, state.cardShow) +
      `<div class="flash-ru" style="font-size:15px;color:var(--muted)">выберите перевод:</div>`;
    $("#flashBack").innerHTML = backHtml(w, lang);
    const others = shuffle(wordsOf(lang).filter(x => x.w !== w.w)).slice(0,3);
    quizMcOpts = shuffle([w, ...others]).map(x => x.ru);
    const ob = $("#mcOpts");
    ob.hidden = false; ob.classList.add("visible");
    ob.innerHTML = quizMcOpts.map(o => `<button class="mc-opt" data-o="${o.replace(/"/g,"&quot;")}">${o}</button>`).join("");
    ob.querySelectorAll(".mc-opt").forEach(b => b.onclick = () => {
      if(ob.dataset.lock) return;         // один ответ на карточку
      ob.dataset.lock = "1";
      const ok = norm(b.dataset.o) === norm(w.ru);
      b.classList.add(ok ? "right" : "wrong");
      if(!ok) ob.querySelectorAll(".mc-opt").forEach(x => { if(norm(x.dataset.o) === norm(w.ru)) x.classList.add("right"); });
      setTimeout(() => grade(ok ? 2 : 0), 700);
    });
    if(!silent && state.autoSpeak && state.cardShow === "pa") sched(() => speak(w.w, lang), 300);
    return;
  }else{ // input
    $("#flashFront").innerHTML = frontHtml(w, lang, state.cardShow === "p" || state.cardShow === "pa" ? "w" : state.cardShow) +
      `<div class="flash-ru" style="font-size:15px;color:var(--muted)">введите перевод:</div>`;
    $("#flashBack").innerHTML = backHtml(w, lang);
    $("#inputRow").hidden = false; $("#inputRow").classList.add("visible");
    const inp = $("#answerInput"); inp.value = "";
    let ckLock = false;                  // Enter не должен оценивать дважды
    const check = () => {
      if(ckLock) return;
      ckLock = true;
      const v = inp.value.trim();
      const ok = matchesTranslation(v, w.ru);
      $("#flashcard").classList.add("flipped");
      setTimeout(() => grade(ok ? 2 : 0), ok ? 600 : 1600);
    };
    $("#answerCheck").onclick = check;
    inp.onkeydown = e => { if(e.key === "Enter" && !e.isComposing && !e.repeat && inp.value.trim()) check(); };
    if(!silent) setTimeout(() => inp.focus(), 200);
    if(!silent && state.autoSpeak) sched(() => speak(w.w, lang), 300);
    return;
  }
  if(!silent && state.autoSpeak && (state.cardShow === "pa" || state.cardShow === "w" || state.cardShow === "wp"))
    sched(() => speak(w.w, lang), 300);
}

$("#flashcard").onclick = e => {
  if(e.target.closest(".speak")){ speak(queue[idx].w, cLangC); return; }
  if(state.cardTest !== "self") return;
  $("#flashcard").classList.toggle("flipped");
  if($("#flashcard").classList.contains("flipped")){
    $("#flashBtns").hidden = false;
    speak(queue[idx].w, cLangC);
  }
};

/* свайпы (только для режима самооценки) */
let touchX = null;
$("#flashcard").addEventListener("touchstart", e => { touchX = e.changedTouches[0].clientX; }, {passive:true});
$("#flashcard").addEventListener("touchend", e => {
  if(touchX === null || state.cardTest !== "self") return;
  const dx = e.changedTouches[0].clientX - touchX;
  touchX = null;
  if(Math.abs(dx) < 60) return;
  if(!$("#flashcard").classList.contains("flipped")) return;
  grade(dx < 0 ? 0 : 3);
}, {passive:true});

/* Pleco-SRS: score0–500, easiness 1.3–3.0, интервал = score/100 дней */
let gradeLock = false;   // защита от двойной оценки (клавиша зажата, свайп + тап)
function grade(g){
  if(gradeLock || idx >= queue.length) return;
  gradeLock = true;
  setTimeout(() => { gradeLock = false; }, 350);
  const w = queue[idx];
  const prev = srsGet(cLangC, w.w);
  const prevLearned = state.learned[cLangC] ? state.learned[cLangC][w.w] : undefined;
  srsUndo.push({w:w.w, g, idx, card: prev ? Object.assign({}, prev) : null, learned: prevLearned, hadLearned: !!(state.learned[cLangC] && Object.prototype.hasOwnProperty.call(state.learned[cLangC], w.w))});
  if(srsUndo.length > 50) srsUndo.shift();
  let c = prev ? Object.assign({}, prev) : {s:0, e:2.5, due:Date.now()};
  if(g === 0){        // не знал
    c.s = Math.max(0, c.s - 150);
    c.e = Math.max(1.3, c.e - 0.2);
  }else if(g === 1){  // почти
    c.s = Math.max(0, c.s - 30);
    c.e = Math.max(1.3, c.e - 0.1);
  }else if(g === 2){  // знал
    c.s = Math.min(500, c.s + Math.round(100 * c.e));
    c.e = Math.min(3.0, c.e + 0.05);
  }else{              // легко
    c.s = Math.min(500, c.s + Math.round(150 * c.e));
    c.e = Math.min(3.0, c.e + 0.1);
  }
  if(g <= 1){
    c.lapses = (+c.lapses || 0) + 1;
    c.lastWrong = Date.now();
  }else{
    c.lapses = 0;
    delete c.lastWrong;
  }
  c.due = Date.now() + Math.max(600000, c.s / 100 * 86400000); // ≥10 мин, иначе score/100 дней
  srsPut(cLangC, w.w, c);
  if(g >= 2){ state.learned[cLangC] = state.learned[cLangC] || {}; state.learned[cLangC][w.w] = true; }
  if(srsStats){
    const kind = ["again","hard","good","easy"][g] || "again";
    srsStats[kind]++;
    srsStats.log.push({w:w.w, g});
  }
  addXp(3);
  idx++;
  if(idx >= queue.length){
    finishSession();
    return;
  }
  persistCardSession();
  showCard();
}

function finishSession(){
  const st = srsStats || {again:0, hard:0, good:0, easy:0, log:[]};
  const total = st.log.length;
  const known = st.good + st.easy;
  const acc = total ? Math.round(known * 100 / total) : 0;
  const lost = st.log.filter(x => x.g <= 1);
  const byW = new Map(wordsOf(cLangC).map(w => [w.w, w]));
  const rows = lost.map(x => {
    const w = byW.get(x.w);
    if(!w) return "";
    return `<div class="sum-row" data-raw><span class="sum-word ${cLangC}">${esc(w.w)}</span>` +
      `<span class="word-ru">${esc(w.ru)}</span><span class="sum-g">${x.g === 0 ? "✗" : "~"}</span></div>`;
  }).join("");
  $("#flashSummary").innerHTML =
    `<h3 class="sum-title">Сессия завершена</h3>
     <div class="sum-stats">
       <span>Точность: <b>${acc}%</b></span>
       <span>Верно: <b>${known} / ${total}</b></span>
     </div>
     <div class="sum-breakdown">
       <span>Не знал: <b>${st.again}</b></span><span>Почти: <b>${st.hard}</b></span>
       <span>Знал: <b>${st.good}</b></span><span>Легко: <b>${st.easy}</b></span>
     </div>
     ${rows ? `<div class="sum-head">Ошибки: <b>${lost.length}</b></div><div class="sum-list">${rows}</div>` : ""}
     <div class="sum-btns">
       ${lost.length ? `<button class="btn primary" data-sum="mistakes">Повторить ошибки (${lost.length})</button>` : ""}
       <button class="btn" data-sum="close">Закрыть сессию</button>
     </div>`;
  $("#flashSummary").hidden = false;
  $("#flashcard").hidden = true;
  $("#flashHint").hidden = true;
  $("#flashBtns").hidden = true;
  $("#mcOpts").hidden = true;
  $("#inputRow").hidden = true;
  $("#flashProgress").textContent = "Готово";
  $("#flashBox").textContent = `${known} / ${total}`;
  const bar = $("#flashBarFill");
  if(bar) bar.style.width = "100%";
  const ubtn = $("#flashUndo");
  if(ubtn) ubtn.hidden = !srsUndo.length;
  renderCardsStats(); renderWords(); renderHome();
  state.cardSession = null;
  save();
  toast("Сессия завершена");
}

$("#flashSummary").onclick = e => {
  const b = e.target.closest("[data-sum]");
  if(!b) return;
  if(b.dataset.sum === "mistakes"){
    const byW = new Map(wordsOf(cLangC).map(w => [w.w, w]));
    const words = (srsStats ? srsStats.log : []).filter(x => x.g <= 1).map(x => byW.get(x.w)).filter(Boolean);
    if(words.length) startSession(words);
  }else{
    $("#flashWrap").hidden = true;
    queue = []; idx = 0; srsUndo = []; srsStats = null;
    state.cardSession = null; save();
  }
};

function undoGrade(){
  if(!srsUndo.length) return;
  const u = srsUndo.pop();
  if(!u) return;
  const w = queue[u.idx];
  if(!w) return;
  gradeLock = false;
  state.srs[cLangC] = state.srs[cLangC] || {};
  if(u.card) state.srs[cLangC][w.w] = u.card;
  else delete state.srs[cLangC][w.w];
  if(state.learned[cLangC]){
    if(u.hadLearned) state.learned[cLangC][w.w] = u.learned;
    else delete state.learned[cLangC][w.w];
  }
  if(srsStats){
    const kind = ["again","hard","good","easy"][u.g] || "again";
    srsStats[kind] = Math.max(0, (srsStats[kind] || 0) - 1);
    if(srsStats.log.length) srsStats.log.pop();
  }
  idx = u.idx;
  $("#flashSummary").hidden = true;
  $("#flashSummary").innerHTML = "";
  $("#flashcard").hidden = false;
  $("#flashHint").hidden = false;
  persistCardSession(); renderCardsStats(); renderWords(); renderHome();
  showCard();
}
$("#flashUndo").onclick = undoGrade;

$$("#flashBtns .btn").forEach(b => b.onclick = () => grade(+b.dataset.g));

document.addEventListener("keydown", e => {
  if(!$("#panel-cards").classList.contains("active") || $("#flashWrap").hidden) return;
  if(e.target && e.target.closest && e.target.closest("input,textarea,select")) return;
  if((e.key === "u" || e.key === "U" || e.key === "н" || e.key === "Н") && !e.ctrlKey && !e.metaKey && !e.altKey){
    e.preventDefault(); undoGrade(); return;
  }
  if(!$("#flashSummary").hidden) return;
  if(state.cardTest !== "self") return;
  if(e.code === "Space"){ e.preventDefault(); $("#flashcard").click(); }
  if(!e.repeat && e.key.length === 1 && "1234".includes(e.key)) grade(+e.key - 1);
});

/* ============================================================
   РЕЧЬ: слушай и говори · роль-плей · монологи + диктофон
============================================================ */
let sLang = "zh", sMode = "hear", hearQ = [], hearI = 0, roleUnitId = null, hearKey = "";

$$("#speakLangSeg .seg-btn").forEach(b => b.onclick = () => setLearnLang(b.dataset.lang));
$$("#speakModeSeg .seg-btn").forEach(b => b.onclick = () => {
  $$("#speakModeSeg .seg-btn").forEach(x => x.classList.remove("active"));
  b.classList.add("active"); sMode = b.dataset.mode; hearQ = []; hearI = 0; renderSpeak();
});

function renderSpeak(){
  stopAllSpeech();
  const area = $("#speakArea");
  if(sMode === "hear"){
    $("#speakHint").textContent = "Слушайте фразу → повторите вслух → сверьтесь с показом → проверьте распознаванием речи.";
    const hk = contentKey(sLang);
    if(hearKey !== hk){ hearKey = hk; hearQ = []; hearI = 0; }
    if(!hearQ.length){
      hearQ = shuffle(collectPhrases(sLang, "all")).slice(0, 6);
      hearI = 0;
    }
    drawHear(area);
  }else if(sMode === "role"){
    $("#speakHint").textContent = "Выберите юнит, слушайте реплики и записывайте свои.";
    drawRole(area);
  }else{
    $("#speakHint").textContent = "Монологи: говорите по заданию и записывайте в диктофон ниже.";
    drawMono(area);
  }
}

function drawHear(area){
  if(hearI >= hearQ.length){
    area.innerHTML = `
      <div class="card pims-done"><svg class="ic"><use href="#i-check-circle"/></svg>Готово! Все 6 фраз прослушаны и произнесены.
        <div style="margin-top:10px"><button class="btn primary" id="hearAgain"><svg class="ic"><use href="#i-rotate"/></svg>Новая серия</button></div></div>`;
    $("#hearAgain").onclick = () => { hearQ = shuffle(collectPhrases(sLang,"all")).slice(0,6); hearI = 0; drawHear(area); };
    return;
  }
  const it = hearQ[hearI];
  area.innerHTML = `
    <div class="card hear-card">
      <div class="pims-top"><span>Фраза ${hearI+1} / ${hearQ.length}</span></div>
      <div class="hear-play"><button class="btn big-play" id="hearPlay"><svg class="ic"><use href="#i-volume"/></svg>Слушать</button>
        <p class="muted">Прослушайте, произнесите вслух, потом — «Показать».</p></div>
      <div class="hear-rev" id="hearRev" hidden>
        <div class="pims-target ${sLang}">${it.t}</div>
        <div class="hear-ru">${it.ru}</div>
        <div class="hear-acts">
          <button class="btn" id="hearSay2"><svg class="ic"><use href="#i-volume"/></svg>Ещё раз</button>
          <button class="btn" id="hearCheck"><svg class="ic"><use href="#i-mic"/></svg>Произнести</button>
          <button class="btn primary" id="hearNext">Далее →</button>
        </div>
        <div class="say-res" id="hearRes"></div>
      </div>
      <button class="btn primary" id="hearReveal" hidden>Показать</button>
    </div>`;
  $("#hearPlay").onclick = () => speak(it.t, sLang);
  const revBtn = $("#hearReveal");   // свой элемент: не раскрываем кнопку следующей карточки
  setTimeout(() => { if(revBtn && revBtn.isConnected) revBtn.hidden = false; }, 1800);
  $("#hearReveal").onclick = () => {
    $("#hearRev").hidden = false;
    $("#hearReveal").hidden = true;
  };
  $("#hearSay2").onclick = () => speak(it.t, sLang);
  $("#hearNext").onclick = () => { hearI++; addXp(3); drawHear(area); };
  $("#hearCheck").onclick = async () => {
    const btn = $("#hearCheck");
    btn.disabled = true; btn.textContent = "… Слушаю";
    const tr = await recognize(sLang);
    btn.disabled = false; btn.innerHTML = ico("mic") + "Произнести";
    const res = $("#hearRes");
    if(tr == null){
      res.innerHTML = `<span class="muted">Распознавание недоступно (нужен Chrome/Edge) — просто произнесите вслух.</span>`;
    }else{
      const s = similarity(tr, it.t);
      res.innerHTML = `<span class="${s >= 60 ? "ok" : "bad"}">«${esc(tr)}» — совпадение ${s}% ${s >= 60 ? "✓" : ico("rotate")}</span>`;
      addXp(3);
    }
  };
}

function drawRole(area){
  const sUnits = unitsOf(sLang);
  if(!roleUnitId || !findUnit(sLang, roleUnitId)) roleUnitId = sUnits[0].id;
  const u = findUnit(sLang, roleUnitId);
  area.innerHTML = `
    <div class="card">
      <div class="role-bar">
        <select id="roleUnit">${sUnits.map(x =>
          `<option value="${x.id}" ${x.id === roleUnitId ? "selected" : ""}>Юнит ${x.n}: ${x.title}</option>`).join("")}</select>
        <button class="btn" id="rolePlayAll"><svg class="ic"><use href="#i-play"/></svg>Диалог целиком</button>
      </div>
      <div class="dialogue ${sLang}">${u.dialogue.map(([t,r],i) => `
        <div class="dl-line" data-i="${i}">
          <div class="dl-who">${i % 2 === 0 ? "A" : "B"}</div>
          <div class="dl-body">
            <div class="dl-target">${t}</div>
            <div class="dl-ru">${r}</div>
          </div>
          <button class="speak" data-say="${t.replace(/"/g,"&quot;")}"><svg class="ic"><use href="#i-volume"/></svg></button>
          <button class="btn mini rec-inline"><svg class="ic"><use href="#i-mic"/></svg></button>
        </div>`).join("")}</div>
      <p class="muted">Запишите только СВОИ реплики (A или B — на выбор), прослушайте и сравните с эталонной озвучкой.</p>
    </div>`;
  $("#roleUnit").onchange = e => { roleUnitId = e.target.value; drawRole(area); };
  $("#rolePlayAll").onclick = () => u.dialogue.forEach(([t], i) => sched(() => speak(t, sLang), i * 2600));
  area.querySelectorAll(".speak").forEach(b => b.onclick = () => speak(b.dataset.say, sLang));
  area.querySelectorAll(".rec-inline").forEach(b => b.onclick = () => inlineRec(b));
}

function drawMono(area){
  area.innerHTML = `
    <div class="card">
      <div class="practice-list">${practiceOf(sLang).map((t,i) => `
        <div class="prac"><span class="prac-n">${i+1}</span><span>${t}</span>
          <button class="prac-say" title="Пример"><svg class="ic"><use href="#i-volume"/></svg></button>
          <button class="btn mini rec-inline"><svg class="ic"><use href="#i-mic"/></svg></button></div>`).join("")}</div>
      <p class="muted">Нажмите микрофон — говорите по заданию, запись появится ниже. Рядом — эталонная фраза.</p>
    </div>`;
  const samples = sLang === "zh"
    ? ["你好，我叫…","我每天…","我觉得…"]
    : sLang === "en"
      ? ["Hello, my name is…","Every day I…","I think that…"]
      : ["السلام عليكم، اسمي…","أنا أدرس العربية كل يوم","أعتقد أن…"];
  area.querySelectorAll(".prac-say").forEach((b,i) => b.onclick = () => speak(samples[i % samples.length], sLang));
  area.querySelectorAll(".rec-inline").forEach(b => b.onclick = () => inlineRec(b));
}

/* ---- инлайн-запись (общий рекордер для строк) ---- */
let inlineRec_ = null, inlineChunks = [], inlineBtn = null;
async function inlineRec(btn){
  if(inlineRec_ && inlineRec_.state === "recording"){ stopInline(btn); toast("⏹ Запись остановлена"); return; }
  if(!(navigator.mediaDevices && window.MediaRecorder)){
    toast("Микрофон недоступен в этом браузере"); return;
  }
  if(inlineBtn && inlineBtn !== btn){ inlineBtn.innerHTML = ico("mic"); }
  try{
    const stream = await navigator.mediaDevices.getUserMedia({audio:true});
    inlineChunks = [];
    inlineRec_ = new MediaRecorder(stream);
    inlineRec_.ondataavailable = e => inlineChunks.push(e.data);
    inlineRec_.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      const blob = new Blob(inlineChunks, {type: inlineRec_.mimeType || "audio/webm"});
      const url = URL.createObjectURL(blob);
      btn.classList.remove("recording"); btn.innerHTML = ico("mic");
      const holder = document.createElement("div");
      holder.className = "rec-item";
      holder.innerHTML = `<div class="note-date"><svg class="ic ic-sm"><use href="#i-record"/></svg> ${new Date().toLocaleTimeString("ru-RU")}</div>
        <audio class="rec-audio" controls src="${url}"></audio>`;
      btn.closest(".dl-line, .prac, .say-row, .card")?.appendChild(holder);
      // копия уходит в IndexedDB — запись останется в «Диктофоне» после перезагрузки
      const ctx = btn.closest(".dl-line") ? "Роль-плей"
                : btn.closest(".prac") ? "Монолог"
                : btn.closest(".say-row") ? "Речь" : "Запись";
      await recPut({
        id: Date.now(), ts: Date.now(), blob,
        label: `${ctx} · ${langNameLower(sLang)}`,
      });
      renderRecs();
      addXp(5); toast("+5 XP · запись готова");
    };
    inlineRec_.start();
    inlineBtn = btn; btn.classList.add("recording"); btn.textContent = "■";
  }catch(e){ toast("Нет доступа к микрофону"); }
}
function stopInline(btn){
  if(inlineRec_ && inlineRec_.state === "recording") inlineRec_.stop();
  if(btn){ btn.innerHTML = ico("mic"); }
}

/* ============================================================
   СЛОВАРЬ (Pleco): поиск, 1 тап → карточка
============================================================ */
let wLang = "zh";
const wThemes = ["мест","вопр","глаг","прил","сущ","врем","чис","фраз","частиц","част"];
const wThemeName = {
  zh:{мест:"местоимения",вопр:"вопросы",глаг:"глаголы",прил:"прилагательные",
      сущ:"существительные",врем:"время",чис:"числа",фраз:"фразы",частиц:"частицы",част:"наречия"},
  ar:{мест:"местоимения",вопр:"вопросы",глаг:"глаголы",прил:"прилагательные",
      сущ:"существительные",врем:"время",чис:"числа",фраз:"фразы",частиц:"частицы/предлоги",част:"наречия"},
  en:{мест:"местоимения",вопр:"вопросы",глаг:"глаголы",прил:"прилагательные",
      сущ:"существительные",врем:"время",чис:"числа",фраз:"фразы",частиц:"частицы",част:"наречия"}};

let wLimit = 120;               // словарь большой — рисуем порциями
const W_PAGE = 120;

let lastDictFiltered = [];
function normSearch(s){
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[\u064B-\u0652\u0640]/g, "")   // арабская огласовка / татвиль
    .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");
}
function dictFiltered(){
  const list = wordsOf(wLang);
  const q = normSearch($("#wordSearch").value.trim());
  const th = $("#wordTheme").value;
  const onlyNew = $("#onlyNew").checked;
  const onlyMist = $("#onlyMistakes") ? $("#onlyMistakes").checked : false;
  const sort = $("#wordSort") ? $("#wordSort").value : "orig";
  let arr = list.filter(w => {
    if(th && w.t !== th) return false;
    if(onlyNew && state.learned[wLang]?.[w.w]) return false;
    if(onlyMist){
      const c = srsGet(wLang, w.w);
      if(!c || !(+c.lapses > 0)) return false;
    }
    if(q){
      const hay = normSearch([w.w, w.p || "", w.tr || "", w.ru || ""].join("\n"));
      if(!hay.includes(q)) return false;
    }
    return true;
  });
  const loc = wLang === "zh" ? "zh" : wLang === "ar" ? "ar" : "en";
  if(sort === "alpha") arr = arr.slice().sort((a, b) => a.w.localeCompare(b.w, loc));
  else if(sort === "status") arr = arr.slice().sort((a, b) => {
    const la = state.learned[wLang]?.[a.w] ? 1 : 0, lb = state.learned[wLang]?.[b.w] ? 1 : 0;
    return la - lb || a.w.localeCompare(b.w, loc);
  });
  return arr;
}

function dictFiltersActive(){
  return !!(
    ($("#wordSearch") && $("#wordSearch").value.trim()) ||
    ($("#wordTheme") && $("#wordTheme").value) ||
    ($("#onlyNew") && $("#onlyNew").checked) ||
    ($("#onlyMistakes") && $("#onlyMistakes").checked) ||
    ($("#wordSort") && $("#wordSort").value !== "orig")
  );
}
function syncDictReset(){
  const b = $("#resetDictFilters");
  if(b) b.hidden = !dictFiltersActive();
}
function resetDictFilters(){
  const s = $("#wordSearch"); if(s) s.value = "";
  const th = $("#wordTheme"); if(th) th.value = "";
  const on = $("#onlyNew"); if(on) on.checked = false;
  const om = $("#onlyMistakes"); if(om) om.checked = false;
  const so = $("#wordSort"); if(so) so.value = "orig";
  wLimit = W_PAGE;
  renderWords();
}
function renderWords(){
  const list = wordsOf(wLang);
  const filtered = dictFiltered();
  lastDictFiltered = filtered;
  syncDictReset();
  $("#wordCount").textContent = `изучено ${list.filter(w => state.learned[wLang]?.[w.w]).length} / ${list.length}`;
  const page = filtered.slice(0, wLimit);
  $("#wordsGrid").innerHTML = page.map(w => {
    const learned = state.learned[wLang]?.[w.w];
    const inSrs = !!srsGet(wLang, w.w);
    const pron = wLang === "zh" ? w.p : w.tr;
    return `<div class="word ${wLang} ${learned ? "learned" : ""}" data-w="${esc(w.w)}">
      <div class="word-star">${learned ? "✓" : ""}${inSrs ? `<svg class="ic ic-sm"><use href="#i-layers"/></svg>` : ""}</div>
      <div class="word-top">
        <div>
          <div class="word-main">${esc(w.w)}</div>
          <div class="word-pron">${esc(pron || "")}</div>
        </div>
        <button class="speak" title="Прослушать"><svg class="ic"><use href="#i-volume"/></svg></button>
      </div>
      <div class="word-ru">${esc(w.ru)}</div>
      <span class="word-tag">${esc(wThemeName[wLang][w.t] || w.t)}</span>
    </div>`;
  }).join("") +
    (filtered.length > page.length
      ? `<button class="btn words-more" id="wordsMore">Показать ещё ${Math.min(W_PAGE, filtered.length - page.length)} (всего ${filtered.length})</button>`
      : "") ||
    `<div class="words-empty"><b>Ничего не найдено</b><span class="muted">Попробуйте изменить запрос или сбросить фильтры</span></div>`;
  const more = $("#wordsMore");
  if(more) more.onclick = () => { wLimit += W_PAGE; renderWords(); };
  const sw = $("#studyWords");
  if(sw){
    const n = Math.min(filtered.length, +state.cardSize || 10);
    sw.disabled = !filtered.length;
    sw.innerHTML = `Учить выбранные <span class="cnt">(${n})</span>`;
  }
  const ub = $("#unlearnTheme");
  if(ub){
    const th = $("#wordTheme").value;
    let n = 0;
    if(th){
      const learnedMap = state.learned[wLang] || {};
      n = list.filter(w => w.t === th && learnedMap[w.w]).length;
    }
    ub.hidden = n === 0;
    const ubc = ub.querySelector(".cnt");
    if(ubc) ubc.textContent = n ? `(${n})` : "";
  }
}

let wordModalW = null, wordReturnFocus = null;
function renderWordModal(){
  const w = wordModalW;
  if(!w) return;
  const learned = !!state.learned[wLang]?.[w.w];
  const inSrs = !!srsGet(wLang, w.w);
  const pron = wLang === "zh" ? (w.p || "") : (w.tr || "");
  $("#wordModalBody").innerHTML =
    `<div class="wm-head">
       <div class="word-main ${wLang}">${esc(w.w)}</div>
       <div class="word-pron">${esc(pron)}</div>
       <span class="word-tag">${esc(wThemeName[wLang][w.t] || w.t)}</span>
     </div>
     <div class="word-ru wm-ru">${esc(w.ru)}</div>
     <div class="wm-acts">
       <button class="btn" data-wa="speak"><svg class="ic ic-sm"><use href="#i-volume"/></svg>Озвучить</button>
       <button class="btn" data-wa="slow"><svg class="ic ic-sm"><use href="#i-volume"/></svg>Медленно</button>
       <button class="btn ${learned ? "" : "primary"}" data-wa="learn">${learned ? "✗ Снять ✓" : "✓ Выучено"}</button>
       <button class="btn ${inSrs ? "" : "primary"}" data-wa="add">${inSrs ? ico("x","ic-sm") : ico("plus","ic-sm")}${inSrs ? "Убрать из колоды" : "В колоду"}</button>
       <button class="btn primary wm-study" data-wa="study"><svg class="ic ic-sm"><use href="#i-play"/></svg>Учить слово</button>
     </div>`;
}
function openWordModal(w){
  const m = $("#wordModal");
  if(m && m.hidden) wordReturnFocus = document.activeElement;
  wordModalW = w;
  renderWordModal();
  if(m) m.hidden = false;
  const cls = $("#wordModalClose");
  if(cls) cls.focus({preventScroll:true});
  if(w && state.autoSpeak) sched(() => { if(wordModalW && wordModalW.w === w.w) speak(w.w, wLang); }, 250);
}
function closeWordModal(){
  const m = $("#wordModal");
  const wasOpen = m && !m.hidden;
  wordModalW = null;
  if(m && wasOpen) m.hidden = true;
  if(wasOpen && wordReturnFocus && document.contains(wordReturnFocus)){
    try{ wordReturnFocus.focus({preventScroll:true}); }catch(e){}
  }
  if(wasOpen) wordReturnFocus = null;
}
$("#wordsGrid").onclick = e => {
  const el = e.target.closest(".word");
  if(!el) return;
  const key = el.dataset.w;
  if(e.target.closest(".speak")){ speak(key, wLang); return; }
  const rec = wordsOf(wLang).find(x => x.w === key);
  if(rec) openWordModal(rec);
};
$$("#wordModal [data-close-word]").forEach(el => el.onclick = closeWordModal);
$("#wordModalBody").onclick = e => {
  const b = e.target.closest("[data-wa]");
  if(!b || !wordModalW) return;
  const w = wordModalW, key = w.w;
  const a = b.dataset.wa;
  if(a === "speak"){ speak(key, wLang); return; }
  if(a === "slow"){ speak(key, wLang, 0.65); return; }
  if(a === "learn"){
    state.learned[wLang] = state.learned[wLang] || {};
    state.learned[wLang][key] = !state.learned[wLang][key];
    if(state.learned[wLang][key]){
      if(!srsGet(wLang, key)){ srsPut(wLang, key, {s:0, e:2.5, due:Date.now()}); addXp(2); }
      toast("✓ Отмечено выученным");
    }else toast("Снято");
  }else if(a === "add"){
    if(srsGet(wLang, key)){
      if(state.srs[wLang]) delete state.srs[wLang][key];
      toast("Убрано из колоды SRS");
    }else{
      srsPut(wLang, key, {s:0, e:2.5, due:Date.now()});
      toast("Добавлено в колоду SRS"); addXp(2);
    }
  }else if(a === "study"){
    closeWordModal();
    goTab("cards");
    startSession([w]);
    return;
  }
  save(); renderWordModal(); renderWords(); renderCardsStats(); renderHome();
};
$("#studyWords").onclick = () => {
  const list = lastDictFiltered.slice(0, +state.cardSize || 10);
  if(!list.length){ toast("Ничего не найдено"); return; }
  closeWordModal();
  goTab("cards");
  startSession(list);
};
$("#unlearnTheme").onclick = () => {
  const th = $("#wordTheme").value;
  if(!th) return;
  const learnedMap = state.learned[wLang] || {};
  const words = wordsOf(wLang).filter(w => w.t === th && learnedMap[w.w]);
  if(!words.length) return;
  const name = wThemeName[wLang][th] || th;
  if(!confirm(`Снять отметку «выучено» у темы «${name}» (${words.length})? Карточки SRS этих слов тоже будут убраны.`)) return;
  words.forEach(w => {
    delete state.learned[wLang][w.w];
    if(state.srs[wLang]) delete state.srs[wLang][w.w];
  });
  save();
  renderWords(); renderCardsStats(); renderHome();
  toast("Отметки темы сняты");
};
$("#randomWord").onclick = () => {
  const list = wordsOf(wLang);
  if(!list.length) return;
  openWordModal(list[Math.floor(Math.random() * list.length)]);
};
let searchTimer = null;
$$("#wordLangSeg .seg-btn").forEach(b => b.onclick = () => setLearnLang(b.dataset.lang));
$("#wordSearch").oninput = () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => { wLimit = W_PAGE; renderWords(); }, 140);
};
$("#wordTheme").onchange = () => { wLimit = W_PAGE; renderWords(); };
$("#wordSort").onchange = () => { wLimit = W_PAGE; renderWords(); };
$("#onlyNew").onchange = () => { wLimit = W_PAGE; renderWords(); };
const onlyMistEl = $("#onlyMistakes");
if(onlyMistEl) onlyMistEl.onchange = () => { wLimit = W_PAGE; renderWords(); };
const resetDictEl = $("#resetDictFilters");
if(resetDictEl) resetDictEl.onclick = resetDictFilters;
document.addEventListener("keydown", e => {
  if(e.key === "Escape" && wordModalW){ closeWordModal(); return; }
  if(e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey &&
     $("#panel-dict").classList.contains("active") &&
     !(e.target && e.target.closest && e.target.closest("input,textarea,select"))){
    e.preventDefault();
    const inp = $("#wordSearch");
    if(inp){ inp.focus(); inp.select(); }
  }
});

/* ============================================================
   ГЛАВНАЯ
============================================================ */
function dueTotal(lang){
  lang = lang || state.lang;
  const now = Date.now();
  let n = 0;
  for(const k in (state.srs[lang] || {})) if(state.srs[lang][k].due <= now) n++;
  for(const k in (state.audioSrs[lang] || {})) if(state.audioSrs[lang][k].due <= now) n++;
  return n;
}
/* ---------- маршрут: 4 шага к разговорному уровню ---------- */
function roadmapState(){
  const lang = state.lang, units = unitsOf(lang);
  const unitsDone = units.filter(u => uStages(lang, u.id).every(Boolean)).length;
  return {
    done: [
      unitsDone >= units.length,
      Object.keys(state.audioSrs[lang] || {}).length > 0,
      Object.keys(state.srs[lang] || {}).length > 0,
      (state.notes || []).length > 0,
    ],
    unitsDone, unitsTotal: units.length,
  };
}

/* ---------- единый язык обучения для всех разделов ---------- */
function setLearnLang(lang){
  if(lang !== "zh" && lang !== "ar" && lang !== "en") lang = "zh";
  const changed = state.lang !== lang;
  state.lang = lang; save();
  cLang = aLang = cLangC = sLang = wLang = lang;
  $$("#learnLangSeg .seg-btn, #courseLangSeg .seg-btn, #audioLangSeg .seg-btn, #cardLangSeg .seg-btn, #speakLangSeg .seg-btn, #wordLangSeg .seg-btn")
    .forEach(x => x.classList.toggle("active", x.dataset.lang === lang));
  if(cur && cur.lang !== lang) closeLesson();
  if(changed && !$("#flashWrap").hidden){
    toast("Сессия закрыта: другой язык карточек");
    $("#flashWrap").hidden = true; queue = []; idx = 0;
    srsUndo = []; srsStats = null;
    const fs = $("#flashSummary"); if(fs){ fs.hidden = true; fs.innerHTML = ""; }
    state.cardSession = null; save();
  }
  aUnit = "all"; hearQ = []; hearI = 0; wLimit = W_PAGE;
  fillAudioUnitSelect();
  const wt = $("#wordTheme");
  if(wt){
    const counts = themeCounts(lang);
    wt.innerHTML = `<option value="">Все темы (${wordsOf(lang).length})</option>` +
      wThemes.map(t => `<option value="${t}">${wThemeName[lang][t]} (${counts[t] || 0})</option>`).join("");
  }
  fillCardThemes();
  if($("#panel-audio").classList.contains("active")) renderAudio();
  if($("#panel-cards").classList.contains("active")) renderCardsStats();
  if($("#panel-speak").classList.contains("active")) renderSpeak();
  if($("#panel-dict").classList.contains("active")) renderWords();
  if($("#panel-course").classList.contains("active") && !cur) renderCourse();
  renderHome();
}
function renderRoadmap(){
  const rs = roadmapState();
  let active = rs.done.findIndex(d => !d);
  if(active < 0) active = rs.done.length - 1;
  $$("#roadmap .road-step").forEach((el, i) => {
    const done = rs.done[i], isActive = i === active && !done;
    el.classList.toggle("done", done);
    el.classList.toggle("active", isActive);
    const b = el.querySelector(".road-badge");
    if(!b) return;
    if(done) b.innerHTML = ico("check");
    else if(isActive) b.innerHTML = (i === 0 ? `<span class="step-count">${rs.unitsDone}/${rs.unitsTotal}</span>` : "") + ico("play");
    else b.innerHTML = ico("chevron-right");
  });
}
function weekActivity(){
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const hist = state.history || {};
  const locale = forecastLocale();
  const out = [];
  for(let i = 6; i >= 0; i--){
    const d = new Date(now.getTime());
    d.setDate(now.getDate() - i);
    const key = dayKey(d);
    let label;
    if(i === 0) label = (typeof window.t === "function") ? window.t("Сегодня") : "Сегодня";
    else{
      try{ label = d.toLocaleDateString(locale, {weekday:"short"}); }
      catch(e){ label = key.slice(5); }
    }
    out.push({key, xp: Math.max(0, +hist[key] || 0), today: i === 0, label});
  }
  return out;
}
function renderWeekActivity(){
  const bars = $("#weekBars");
  if(!bars) return;
  const days = weekActivity();
  const total = days.reduce((s, d) => s + d.xp, 0);
  const max = Math.max(1, +state.goal || 100, ...days.map(d => d.xp));
  const sum = $("#weekSum");
  if(sum){
    const label = (typeof window.t === "function") ? window.t("XP за 7 дней") : "XP за 7 дней";
    sum.textContent = `${label}: ${total} XP`;
  }
  bars.innerHTML = days.map(d => {
    const h = d.xp ? Math.max(8, Math.round(d.xp / max * 100)) : 0;
    const lbl = esc(d.label);
    return `<div class="week-col${d.today ? " today" : ""}" role="img" aria-label="${lbl}: ${d.xp} XP">` +
      `<span class="week-val${d.xp ? "" : " zero"}">${d.xp}</span>` +
      `<span class="week-track"><span class="week-bar" style="height:${h}%"></span></span>` +
      `<span class="week-day">${lbl}</span></div>`;
  }).join("");
}
// Быстрый старт не меняет настройки обычной колоды.
function quickDeck(lang){
  const {due, fresh} = dueCards(lang, "");
  const mistakes = due.length ? [] : mistakeCards(lang, "");
  const pool = due.length ? due : mistakes.length ? mistakes : fresh;
  const label = due.length ? "К повторению" : mistakes.length ? "Ошибки" : "Новые";
  return {label, words: shuffle(pool).slice(0, 5)};
}

function renderQuickCards(){
  const btn = $("#quickCards");
  const active = () => !$("#flashWrap").hidden && idx < queue.length;
  const resume = active();
  const deck = resume ? null : quickDeck(state.lang);
  btn.hidden = !resume && !deck.words.length;
  if(btn.hidden) return;
  const label = resume ? "Продолжить" : deck.label;
  const count = resume ? `${idx+1}/${queue.length}` : deck.words.length;
  btn.innerHTML = `${ico("layers")}<span>Карточки</span> · <span>${label}</span><b>${count}</b>`;
  btn.onclick = () => {
    const words = active() ? null : quickDeck(state.lang).words;
    goTab("cards");
    if(words && words.length) startSession(words);
    if(!active()) return;
    const target = state.cardTest === "input" ? $("#answerInput") : $("#flashcard");
    target.focus({preventScroll:true});
    target.scrollIntoView({block:"center", behavior:REDUCED_MOTION.matches ? "auto" : "smooth"});
  };
}

function renderHome(){
  const h = new Date().getHours();
  $("#hGreet").textContent = h < 6 ? "Доброй ночи!" : h < 12 ? "Доброе утро!" : h < 18 ? "Добрый день!" : "Добрый вечер!";

  const lang = state.lang, units = unitsOf(lang);
  const done = units.filter(u => uStages(lang, u.id).every(Boolean)).length;
  $("#hUnits").textContent = `${done}/${units.length}`;
  $("#hUnitsLabel").textContent = lang === "ar" ? "юнитов араб." : lang === "en" ? "юнитов англ." : "юнитов кит.";
  $("#learnLangMeta").textContent = `${done} из ${units.length} юнитов пройдено`;
  $("#hDue").textContent = dueTotal(lang);
  renderQuickCards();

  const ref = resumeRef(lang);
  const cbtn = $("#continueBtn");
  if(ref){
    const u = findUnit(lang, ref.uid);
    const st = STAGES[ref.stage];
    $("#hNext").textContent = `${langName(lang)} · юнит ${u.n} «${u.title}»`;
    const completed = uStages(lang, ref.uid);
    $("#continueInfo").innerHTML = `
      <div class="hero-goal">${esc(u.goal)}</div>
      <div class="cont-stage">${ico(st.icon)} Этап ${ref.stage+1} из ${STAGES.length}: ${st.name}</div>
      <div class="lesson-track" aria-hidden="true">${STAGES.map((_, i) =>
        `<i class="${completed[i] ? "done" : i === ref.stage ? "current" : ""}"></i>`).join("")}</div>`;
    cbtn.innerHTML = `${ico("play")} ${(done === 0 && ref.stage === 0) ? "Начать первый урок" : "Продолжить урок"}`;
    cbtn.onclick = () => { goTab("course"); openLesson(lang, ref.uid, ref.stage); };
  }else{
    $("#hNext").textContent = "Курс пройден!";
    $("#continueInfo").innerHTML = `<div class="hero-goal">Закрепляйте речь в аудио, карточках и разговорных тренажёрах — или переключите язык обучения.</div>`;
    cbtn.innerHTML = `${ico("headphones")} Закрепить в аудио`;
    cbtn.onclick = () => goTab("audio");
  }
  renderRoadmap();
  renderWeekActivity();
  renderTop();
}
$$("#learnLangSeg .seg-btn").forEach(b => b.onclick = () => setLearnLang(b.dataset.lang));

$("#goalSel").onchange = e => { state.goal = +e.target.value; save(); renderTop(); };
const rateSelEl = $("#rateSel");
if(rateSelEl){
  rateSelEl.onchange = e => { state.rate = +e.target.value || 0.9; save(); syncRateUi(); };
}
$("#resetProgress").onclick = () => {
  if(!confirm("Сбросить весь прогресс (курс, XP, карточки, заметки)?")) return;
  STATE_KEYS.forEach(k => { try{ localStorage.removeItem("s90_"+k); }catch(e){} });
  location.reload();
};

/* ============================================================
   НАСТРОЙКИ (модальное окно)
============================================================ */
let settingsReturnFocus = null;
function openSettings(){
  const m = $("#settingsModal");
  if(!m || !m.hidden) return;
  settingsReturnFocus = document.activeElement;
  m.hidden = false;
  document.body.classList.add("modal-open");
  $("#goalSel").value = String(state.goal);
  const rs = $("#rateSel");
  if(rs) rs.value = String(state.rate);
  syncUiLang();
  const card = m.querySelector(".modal-card");
  if(card) card.scrollTop = 0;
  const cls = $("#settingsClose");
  if(cls) cls.focus({preventScroll:true});
}
function closeSettings(restore = true){
  const m = $("#settingsModal");
  if(!m || m.hidden) return;
  m.hidden = true;
  const ob = $("#onboard");
  if(!ob || ob.hidden) document.body.classList.remove("modal-open");
  if(restore !== false && settingsReturnFocus && document.contains(settingsReturnFocus)){
    try{ settingsReturnFocus.focus({preventScroll:true}); }catch(e){}
  }
  settingsReturnFocus = null;
}
const settingsBtnEl = $("#settingsBtn");
if(settingsBtnEl) settingsBtnEl.onclick = openSettings;
$("#settingsClose").onclick = closeSettings;
$("#settingsModal").addEventListener("click", e => {
  if(e.target.closest("[data-close-modal]")) closeSettings();
});

/* ============================================================
   ЗНАКОМСТВО (первый запуск, 4 шага)
   onboarded хранится отдельно от STATE_KEYS — сброс прогресса
   не запускает знакомство заново.
============================================================ */
const OB_GOALS = [50, 100, 200];
let obLang = "zh", obGoal = 100, obStep = 0;

function obSyncPicks(){
  $$("#onboard .ob-lang").forEach(b => b.classList.toggle("selected", b.dataset.oblang === obLang));
  $$("#onboard .ob-goal").forEach(b => b.classList.toggle("selected", +b.dataset.obgoal === obGoal));
  const ui = (typeof getUiLang === "function") ? getUiLang() : "ru";
  $$("#obUiLangSeg .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.ualang === ui));
}
function obShow(step){
  obStep = Math.max(0, Math.min(3, step));
  const box = $("#onboard");
  if(!box) return;
  box.hidden = false;
  document.body.classList.add("modal-open");
  $$("#onboard .ob-step").forEach(el => { el.hidden = +el.dataset.step !== obStep; });
  $$("#obDots .ob-dot").forEach((dot, i) => dot.classList.toggle("active", i === obStep));
  $("#obBack").hidden = obStep === 0;
  $("#obSkip").hidden = !LS.get("onboarded", 0);
  const card = box.querySelector(".ob-card");
  if(card) card.scrollTop = 0;
  obSyncPicks();
}
function obClose(){
  const box = $("#onboard");
  if(box) box.hidden = true;
  const sm = $("#settingsModal");
  if(!sm || sm.hidden) document.body.classList.remove("modal-open");
}
function startOnboard(){
  obLang = state.lang || "zh";
  obGoal = OB_GOALS.includes(+state.goal) ? +state.goal : 100;
  obShow(0);
}
function finishOnboard(dest){
  LS.set("onboarded", 1);
  state.goal = obGoal;
  save();
  setLearnLang(obLang);
  obClose();
  $("#goalSel").value = String(state.goal);
  if(dest === "lesson"){
    goTab("course");
    const first = unitsOf(state.lang)[0];
    if(first) openLesson(state.lang, first.id, 0);
  }else{
    goTab("home");
  }
  renderHome();
}
const obStartEl = $("#obStart");
if(obStartEl) obStartEl.onclick = () => obShow(1);
$$("#onboard .ob-lang").forEach(b => b.onclick = () => { obLang = b.dataset.oblang; obSyncPicks(); });
$$("#obUiLangSeg .seg-btn").forEach(b => b.onclick = () => {
  if(typeof setUiLang === "function") setUiLang(b.dataset.ualang);
  obSyncPicks();
});
$$("#onboard .ob-goal").forEach(b => b.onclick = () => { obGoal = +b.dataset.obgoal; obSyncPicks(); });
$("#obBack").onclick = () => obShow(obStep - 1);
const obPrev2El = $("#obPrev2");
if(obPrev2El) obPrev2El.onclick = () => obShow(obStep - 1);
$("#obNext2").onclick = () => obShow(2);
$("#obPrev3").onclick = () => obShow(1);
$("#obNext3").onclick = () => obShow(3);
$("#obFinishHome").onclick = () => finishOnboard("home");
$("#obFinishLesson").onclick = () => finishOnboard("lesson");
$("#obSkip").onclick = () => { LS.set("onboarded", 1); obClose(); renderHome(); };
const obReplayEl = $("#onboardReplayBtn");
if(obReplayEl) obReplayEl.onclick = () => { closeSettings(false); startOnboard(); };

document.addEventListener("keydown", e => {
  const ob = $("#onboard"), sm = $("#settingsModal"), wm = $("#wordModal");
  if(e.key === "Tab"){
    if(wm && !wm.hidden) return trapFocus(wm, e);
    if(ob && !ob.hidden) return trapFocus(ob, e);
    if(sm && !sm.hidden) return trapFocus(sm, e);
    return;
  }
  if(e.key !== "Escape") return;
  if(ob && !ob.hidden){
    if(LS.get("onboarded", 0)) obClose();   // первый запуск нельзя закрыть Esc
    return;
  }
  if(wm && !wm.hidden){ closeWordModal(); return; }
  if(sm && !sm.hidden) closeSettings();
});

/* ============================================================
   ДИКТОФОН + ДНЕВНИК
   Записи голоса хранятся в IndexedDB устройства (переживают
   перезагрузку и закрытие вкладки), а не только в памяти вкладки.
============================================================ */
let mediaRec = null, recChunks = [], recURL = null, recTimer = null, recSec = 0, recLang = "zh";
const recUrls = new Map();                 // id → objectURL, чтобы не плодить утечки
function recSupported(){ return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder); }

/* ---- минимальный слой IndexedDB ---- */
function idbOpen(){
  return new Promise((res, rej) => {
    if(!window.indexedDB) return rej(new Error("no idb"));
    const rq = indexedDB.open("speak90-audio", 1);
    rq.onupgradeneeded = () => {
      const db = rq.result;
      if(!db.objectStoreNames.contains("recs")) db.createObjectStore("recs", {keyPath:"id"});
    };
    rq.onsuccess = () => res(rq.result);
    rq.onerror = () => rej(rq.error);
  });
}
function idbTx(mode, fn){
  return idbOpen().then(db => new Promise((res, rej) => {
    const tx = db.transaction("recs", mode);
    try{ fn(tx.objectStore("recs"), res); }catch(e){ rej(e); }
    tx.onerror = () => rej(tx.error);
    tx.oncomplete = () => res();
  }));
}
async function recPut(rec){
  try{
    await idbTx("readwrite", store => store.put(rec));
    const all = await recAll();
    if(all.length > 60){                    // экономим память телефона: не больше 60 записей
      const old = all.sort((a,b) => a.ts - b.ts).slice(0, all.length - 60);
      await idbTx("readwrite", store => old.forEach(r => store.delete(r.id)));
    }
  }catch(e){}
}
async function recAll(){
  try{
    return await new Promise((res, rej) => {
      idbTx("readonly", (store, done) => {
        const rq = store.getAll();
        rq.onsuccess = () => { res(rq.result || []); done(); };
        rq.onerror = () => rej(rq.error);
      }).catch(rej);
    });
  }catch(e){ return []; }
}
async function recRemove(id){ try{ await idbTx("readwrite", store => store.delete(id)); }catch(e){} }
async function recWipe(){ try{ await idbTx("readwrite", store => store.clear()); }catch(e){} }

async function renderRecs(){
  const list = await recAll();
  list.sort((a,b) => b.ts - a.ts);
  recUrls.forEach(u => URL.revokeObjectURL(u));
  recUrls.clear();
  const box = $("#recList");
  if(!list.length){
    box.innerHTML = `<div class="muted">Записи появятся здесь и сохранятся на устройстве — даже после перезагрузки страницы.</div>`;
    $("#recPlay").disabled = true;
    $("#recClear").disabled = true;
    return;
  }
  $("#recPlay").disabled = false;
  $("#recClear").disabled = false;
  box.innerHTML = list.map(r => {
    const url = URL.createObjectURL(r.blob);
    recUrls.set(r.id, url);
    const d = new Date(r.ts);
    return `<div class="rec-item" data-id="${r.id}">
      <div class="note-date">
        <span><svg class="ic ic-sm"><use href="#i-record"/></svg> ${d.toLocaleDateString("ru-RU")} ${d.toLocaleTimeString("ru-RU")} · ${esc(r.label || "запись")}${r.dur ? " · " + fmt(r.dur) : ""}</span>
        <button class="rec-del" title="Удалить запись">✕</button>
      </div>
      <audio class="rec-audio" controls src="${url}"></audio>
    </div>`;
  }).join("");
  box.querySelectorAll(".rec-del").forEach(b => b.onclick = async () => {
    const id = +b.closest(".rec-item").dataset.id;
    await recRemove(id);
    toast("Запись удалена");
    renderRecs();
  });
  const lastId = list[0].id;
  $("#recPlay").onclick = () => { const u = recUrls.get(lastId); if(u){ const a = new Audio(u); a.play(); } };
}
function loadRecordings(){ renderRecs(); }

$("#recBtn").onclick = async () => {
  if(mediaRec && mediaRec.state === "recording"){ stopRec(); return; }
  if(!recSupported()){
    $("#recHint").textContent = "Диктофон недоступен в этом браузере. Используйте голосовые заметки телефона.";
    return;
  }
  try{
    const stream = await navigator.mediaDevices.getUserMedia({audio:true});
    recChunks = [];
    recLang = sLang;
    mediaRec = new MediaRecorder(stream);
    mediaRec.ondataavailable = e => recChunks.push(e.data);
    mediaRec.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      const blob = new Blob(recChunks, {type: mediaRec.mimeType || "audio/webm"});
      recURL = URL.createObjectURL(blob);
      $("#recPlay").disabled = false;
      $("#recClear").disabled = false;
      $("#recHint").textContent = `Запись ${fmt(recSec)} сохранена на устройстве — послушайте и сравните с эталоном`;
      await recPut({
        id: Date.now(), ts: Date.now(), dur: recSec, blob,
        label: `Диктофон · ${langNameLower(recLang)}`,
      });
      addXp(5);
      renderRecs();
    };
    mediaRec.start();
    recSec = 0;
    $("#recBtn").innerHTML = `<svg class="ic"><use href="#i-stop"/></svg>Стоп`;
    $("#recBtn").classList.add("recording");
    $("#recHint").textContent = "Запись… говорите вслух (макс. 3 мин)";
    recTimer = setInterval(() => {
      recSec++;
      $("#recTimer").textContent = fmt(recSec);
      if(recSec >= 180) stopRec();
    }, 1000);
  }catch(err){
    $("#recHint").textContent = "Нет доступа к микрофону. Разрешите доступ в настройках браузера.";
  }
};
function stopRec(){
  if(mediaRec && mediaRec.state === "recording") mediaRec.stop();
  clearInterval(recTimer);
  $("#recBtn").innerHTML = `<svg class="ic"><use href="#i-record"/></svg>Записать`;
  $("#recBtn").classList.remove("recording");
}
function fmt(s){ return String(Math.floor(s/60)).padStart(2,"0") + ":" + String(s%60).padStart(2,"0"); }
$("#recClear").onclick = async () => {
  if(!confirm("Удалить все записи голоса с устройства?")) return;
  await recWipe();
  recURL = null; recSec = 0;
  $("#recTimer").textContent = "00:00";
  $("#recPlay").disabled = true; $("#recClear").disabled = true;
  $("#recHint").textContent = "";
  toast("Все записи удалены");
  renderRecs();
};
function renderNotes(){
  $("#notesList").innerHTML = state.notes.slice().reverse().map(n => `
    <div class="note"><div class="note-date">${esc(n.date)}</div>${esc(n.text)}</div>`).join("") ||
    `<div class="muted">Пока пусто. Записывайте каждый день: что проговорили вслух.</div>`;
}
$("#saveNote").onclick = () => {
  const v = $("#voiceNote").value.trim();
  if(!v) return;
  state.notes.push({date: new Date().toLocaleDateString("ru-RU"), text: v});
  save(); $("#voiceNote").value = ""; $("#noteSaved").textContent = "✓ Сохранено";
  setTimeout(() => $("#noteSaved").textContent = "", 2000);
  addXp(5);
  renderNotes();
};

/* ============================================================
   РЕЗЕРВНАЯ КОПИЯ ПРОГРЕССА (экспорт / импорт JSON)
============================================================ */
function exportProgress(){
  const data = {app:"speak90", v:1, date:new Date().toISOString(), state:{}};
  STATE_KEYS.forEach(k => data.state[k] = state[k]);
  const blob = new Blob([JSON.stringify(data, null, 2)], {type:"application/json"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `speak90-${todayKey()}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast("Копия прогресса сохранена");
}
function importProgress(file){
  const rd = new FileReader();
  rd.onload = () => {
    try{
      const data = JSON.parse(rd.result);
      const st = data && data.state;
      if(!st || typeof st !== "object") throw new Error("bad format");
      let n = 0;
      STATE_KEYS.forEach(k => { if(st[k] !== undefined){ state[k] = st[k]; n++; } });
      if(!n) throw new Error("no keys");
      save();
      $("#importMsg").textContent = `✓ Импортировано полей: ${n}`;
      toast("Копия загружена — обновляем…");
      setTimeout(() => location.reload(), 900);
    }catch(e){
      $("#importMsg").textContent = "✗ Файл не похож на копию speak90";
      toast("Не удалось прочитать копию");
    }
  };
  rd.readAsText(file);
}
$("#exportBtn").onclick = exportProgress;
$("#importBtn").onclick = () => $("#importFile").click();
$("#importFile").onchange = e => {
  const f = e.target.files && e.target.files[0];
  if(f) importProgress(f);
  e.target.value = "";
};

/* ============================================================
   PWA
============================================================ */
if("serviceWorker" in navigator && location.protocol.startsWith("http")){
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").then(reg => {
      const bar = $("#updateBar");
      let userAsked = false;
      const showUpdate = worker => {
        if(!bar || !worker) return;
        bar.hidden = false;
        const now = $("#updateNow"), later = $("#updateLater");
        if(now) now.onclick = () => {
          userAsked = true;
          bar.hidden = true;
          try{ worker.postMessage({type:"SKIP_WAITING"}); }catch(e){}
          setTimeout(() => { if(userAsked) location.reload(); }, 1200);  // страховка, если controllerchange не придёт
        };
        if(later) later.onclick = () => { bar.hidden = true; };
      };
      if(reg.waiting) showUpdate(reg.waiting);
      reg.addEventListener("updatefound", () => {
        const nw = reg.installing;
        if(!nw) return;
        nw.addEventListener("statechange", () => {
          if(nw.state === "installed" && navigator.serviceWorker.controller) showUpdate(nw);
        });
      });
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if(userAsked) location.reload();
      });
      document.addEventListener("visibilitychange", () => {
        if(document.visibilityState === "visible"){ try{ reg.update().catch(() => {}); }catch(e){} }
      });
    }).catch(() => {});
  });
}
let deferredPrompt = null;
window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault(); deferredPrompt = e; $("#installBtn").hidden = false;
});
$("#installBtn").onclick = async () => {
  if(!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  $("#installBtn").hidden = true;
};

/* ============================================================
   ЯЗЫК ИНТЕРФЕЙСА (i18n.js: русский ↔ 中文)
============================================================ */
function syncUiLang(){
  const l = (typeof getUiLang === "function") ? getUiLang() : "ru";
  $$("#uiLangSeg .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.ualang === l));
  $$("#obUiLangSeg .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.ualang === l));
}
$$("#uiLangSeg .seg-btn").forEach(b => b.onclick = () => {
  if(typeof setUiLang === "function") setUiLang(b.dataset.ualang);
});
/* смена языка интерфейса: обновляем активный раздел с учебными материалами */
function onUiLangChange(){
  syncUiLang();
  stopAllSpeech();
  if($("#panel-course").classList.contains("active")){
    if(cur) renderStage(); else renderCourse();
  }
  if($("#panel-audio").classList.contains("active")) renderAudio();
  if($("#panel-cards").classList.contains("active")){
    renderCardsStats();
    if(!$("#flashWrap").hidden){
      const fresh = wordsOf(cLangC);
      queue = queue.map(x => fresh.find(y => y.w === x.w) || x);
      showCard();
    }
  }
  if($("#panel-speak").classList.contains("active")) renderSpeak();
  if($("#panel-dict").classList.contains("active")) renderWords();
  renderHome();
}
document.addEventListener("uilang", onUiLangChange);

/* проверка звука: по фразе на каждый язык курса — с реальным определением старта */
const ttsTestBtn = $("#ttsTest");
if(ttsTestBtn) ttsTestBtn.onclick = async () => {
  const hint = $("#ttsHint");
  if(!TTS.supported){
    if(hint) hint.textContent = "Голосовой синтез недоступен в этом браузере";
    return;
  }
  TTS.load();
  if(!TTS.voices.length){
    if(hint) hint.textContent = "Голоса ещё загружаются — повторите через минуту";
    return;
  }
  const phrase = { zh:"你好！", ar:"مرحبا!", en:"Hello!" };
  const names  = { zh:"китайский", ar:"арабский", en:"английский" };
  const order = ["zh","ar","en"], res = [], missing = [];
  for(const l of order){
    if(hint) hint.textContent = "Проверяем: " + names[l] + "…";
    if(!ttsPickVoice(l)){ missing.push(names[l]); res.push(names[l] + " ✗"); continue; }
    const ok = await ttsProbe(phrase[l], l);
    res.push(names[l] + (ok ? " ✓" : " ✗"));
    if(hint) hint.textContent = res.join(" · ") + " …";
    await new Promise(r => setTimeout(r, 450));
  }
  const dead = res.filter(x => x.indexOf("✗") >= 0).length;
  const tail = missing.length
    ? " — не найдены голоса: " + missing.join(", ") + ", установите их в настройках телефона"
    : dead
      ? " — голоса есть, но звук не идёт: откройте сайт в Chrome / Safari"
      : " — слушайте: китайский → арабский → английский";
  if(hint) hint.textContent = res.join(" · ") + tail;
  if(!dead) speak("你好！", "zh");
};

/* ============================================================
   ИНИЦИАЛИЗАЦИЯ
============================================================ */
/* декоративные SVG-иконки не читаются скринридерами */
(function hideDecorativeIcons(root){
  const hide = el => {
    if(!el || el.nodeType !== 1) return;
    if(el.matches && el.matches("svg.ic")) el.setAttribute("aria-hidden", "true");
    if(el.querySelectorAll) el.querySelectorAll("svg.ic:not([aria-hidden])").forEach(s => s.setAttribute("aria-hidden", "true"));
  };
  hide(document.body);
  if(window.MutationObserver)
    new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(hide))).observe(document.body, {childList:true, subtree:true});
})(document.body);

$("#goalSel").value = String(state.goal);
$$("#cardShowSeg .seg-btn").forEach(x => x.classList.toggle("active", x.dataset.show === state.cardShow));
$$("#cardTestSeg .seg-btn").forEach(x => x.classList.toggle("active", x.dataset.test === state.cardTest));
syncCardSetup();
$("#autoSpeak").checked = state.autoSpeak;
applyTheme();
syncThemeUi();
syncUiLang();
setLearnLang(state.lang);
renderTop();
renderCourse();
renderCardsStats();
if(restoreCardSession()) renderQuickCards();
renderWords();
renderSpeak();
renderNotes();
loadRecordings();
syncRateUi();
if(!LS.get("onboarded", 0)) startOnboard();
