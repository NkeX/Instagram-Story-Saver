const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const manifest=require('../manifest.json');
const en=require('../_locales/en/messages.json');
const ru=require('../_locales/ru/messages.json');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
// Model Chrome's documented locale fallback; actual Chrome integration is manual.
function mockMessage(locale,key,substitutions=[]){
  const dict=locale.split(/[-_]/)[0]==='ru'?ru:en;
  const entry=dict[key]||en[key];if(!entry)return '';
  return entry.message.replace(/\$([a-z0-9_]+)\$/gi,(_,name)=>{
    const index=Number(entry.placeholders[name.toLowerCase()].content.slice(1));return substitutions[index-1]??'';
  });
}
function mount(locale,options={}){
  let click;const attrs={};const status={style:{}};const button={setAttribute:(k,v)=>attrs[k]=v,addEventListener:(k,fn)=>{if(k==='click')click=fn;}};
  const root={style:{},attachShadow:()=>({querySelector:s=>s==='button'?button:status}),isConnected:true};
  const ctx=vm.createContext({chrome:{i18n:{getMessage:(...args)=>mockMessage(locale,...args)}},document:{createElement:()=>root,querySelectorAll:()=>[],documentElement:{}},location:{pathname:'/stories/highlights/17960530063847316/'},window:{addEventListener(){}},innerWidth:1000,innerHeight:1000,URL,setInterval(){},setTimeout(){},clearTimeout(){}});
  for(const file of ['security.js','story-core.js','content.js'])vm.runInContext(read(file),ctx);
  return {button,attrs,status,click:()=>click({isTrusted:true,preventDefault(){},stopPropagation(){}})};
}
test('manifest declares English as default with localized description and no new permissions',()=>{
  assert.equal(manifest.default_locale,'en');assert.equal(manifest.description,'__MSG_description__');assert.ok(en.description.message);assert.ok(ru.description.message);assert.deepEqual(manifest.permissions,['downloads','offscreen']);
});
test('English and Russian dictionaries contain matching keys and placeholders',()=>{
  assert.deepEqual(Object.keys(en).sort(),Object.keys(ru).sort());
  for(const key of Object.keys(en)){assert.ok(en[key].message.trim());assert.ok(ru[key].message.trim());assert.deepEqual(Object.keys(en[key].placeholders||{}),Object.keys(ru[key].placeholders||{}));}
  for(const file of ['content.js','background.js','offscreen.js','recorder.js','security.js','story-core.js','post-content.js','post-core.js']){
    for(const [,key] of read(file).matchAll(/['"](err_[a-z0-9_]+)['"]/g))assert.ok(en[key]&&ru[key],`${file}: ${key}`);
    for(const [,key] of read(file).matchAll(/\b(?:notify|t)\('([a-z][a-z0-9_]+)'/g))assert.ok(en[key]&&ru[key],`${file}: ${key}`);
  }
});
test('English locale displays translated tooltip, accessible name and loading status',async()=>{
  const ui=mount('en-US');assert.equal(ui.button.title,'Download current story');assert.equal(ui.attrs['aria-label'],ui.button.title);await ui.click();assert.equal(ui.status.textContent,'The story is still loading.');
});
test('Russian locale displays Russian UI; unsupported locale falls back to English',async()=>{
  const russian=mount('ru-RU');await russian.click();assert.equal(russian.button.title,'Скачать текущую историю');assert.equal(russian.status.textContent,'История ещё загружается.');
  const other=mount('et');await other.click();assert.equal(other.button.title,'Download current story');assert.equal(other.status.textContent,'The story is still loading.');
});
test('progress placeholders and error codes are localizable in both languages',()=>{
  assert.equal(mockMessage('en','record_progress_wait',['42']),'Saving video: 42%. Do not switch stories.');assert.equal(mockMessage('ru','record_progress',['42']),'Сохранение видео: 42%.');
  const core=require('../story-core.js');const err=core.resolve(core.route('/stories/alice/123/'),{type:'video',urls:[]},null,'').error;assert.equal(err,'err_no_video_url');assert.ok(mockMessage('en',err));assert.ok(mockMessage('ru',err));
});
