(() => {
  const bridge = window.Speak90Native;
  if (!bridge) return;
  let next = 0, active;
  const events = new EventTarget();
  window.s90voices = () => events.dispatchEvent(new Event('voiceschanged'));
  window.s90event = (id, kind) => {
    if (!active || active.id !== id) return;
    const u = active.u;
    if (kind !== 'start') active = null;
    const fn = u['on' + kind];
    if (fn) fn.call(u);
  };
  Object.defineProperty(window, 'SpeechSynthesisUtterance', {value:class {
    constructor(text) {this.text=text; this.rate=1; this.lang='ru-RU';}
  }});
  Object.defineProperty(window, 'speechSynthesis', {value:Object.assign(events, {
    getVoices: () => JSON.parse(bridge.voices()).map(lang => ({lang, name:'Android '+lang})),
    cancel(){active=null; bridge.cancel();},
    resume(){},
    speak(u){
      if(!u.text.trim()) return;
      const id=String(++next);
      active={id,u};
      bridge.speak(id,u.text,u.lang,u.rate);
    }
  })});
  document.querySelector('#installVoices').onclick = () => bridge.install();
})();

window.s90back = () => {
  if (!document.querySelector('#settingsModal').hidden) closeSettings();
  else if (!document.querySelector('#wordModal').hidden) closeWordModal();
  else if (document.querySelector('#panel-course.active') && cur) closeLesson();
  else if (!document.querySelector('#panel-home.active')) goTab('home');
  else return false;
  return true;
};
