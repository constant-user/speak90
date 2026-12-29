const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--disable-gpu']});
try{
const p=await browser.newPage({viewport:{width:360,height:780},isMobile:true,hasTouch:true});
const errors=[];
p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
await p.route('**/*',r=>r.fulfill({path:'out/assets'+new URL(r.request().url()).pathname}));
await p.addInitScript(()=>{
localStorage.setItem('s90_onboarded','1');
window.calls=[];
window.Speak90Native={voices:()=>JSON.stringify(['zh-CN','ar-SA','en-US','ru-RU']),cancel(){},
speak(id,text,tag,rate){calls.push([tag,text,rate]);setTimeout(()=>{s90event(id,'start');s90event(id,'end')},20)},
install(){window.installed=true},save(json){window.copy=JSON.parse(json)}};
});
await p.goto('https://appassets.androidplatform.net/index.html');
await p.evaluate(()=>{document.querySelector('#installVoices').click();exportProgress()});
assert(await p.evaluate(()=>installed && copy.app==='speak90'));
await p.evaluate(()=>document.querySelector('#ttsTest').onclick());
console.log(await p.evaluate(()=>calls));
assert.deepEqual(await p.evaluate(()=>calls.map(c=>c[0])),['zh-CN','ar-SA','en-US']);
for(const lang of ['zh','ar','en']){
await p.evaluate(l=>{goTab('home');setLearnLang(l)},lang);
assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
await p.click('#quickCards',{timeout:3000});
assert(await p.evaluate(()=>queue.length===5&&idx===0&&!$('#flashWrap').hidden));
await p.evaluate(()=>{grade(2);goTab('home')});
await p.reload();
await p.click('#quickCards',{timeout:3000});
assert(await p.evaluate(()=>idx===1));
}
assert(await p.evaluate(()=>s90back() && !!document.querySelector("#panel-home.active")));
assert(await p.evaluate(()=>{let n=0;const u=new SpeechSynthesisUtterance("check");u.onend=()=>n++;speechSynthesis.speak(u);speechSynthesis.cancel();s90event(String(calls.length),"end");return n===0}));
assert(await p.evaluate(()=>{Speak90Native.voices=()=>"[]";s90voices();return !ttsPickVoice("en")}));
assert.deepEqual(errors,[]);
console.log('PASS');
}finally{await browser.close()}
})()
