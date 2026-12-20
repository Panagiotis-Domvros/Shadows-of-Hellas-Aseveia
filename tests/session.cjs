const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2]||'index.html','utf8'),src=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const els=new Map(),storage=new Map();let dynamic=new Map();
class Element{constructor(id=''){this.id=id;this.hidden=false;this.open=false;this.disabled=false;this.isConnected=true;this.style={setProperty(k,v){this[k]=v}};this.classList={add(){},remove(){},toggle(){}};this.attrs={};this.handlers={};this.children=[];this._html='';this.textContent='';}
 set innerHTML(t){this._html=t;this.children=[];if(this.id==='modal-body'){dynamic.clear();for(const m of t.matchAll(/\bid="([^"]+)"/g))dynamic.set(m[1],new Element(m[1]))}}get innerHTML(){return this._html}
 setAttribute(k,v){this.attrs[k]=v}removeAttribute(k){delete this.attrs[k]}addEventListener(k,f){this.handlers[k]=f}appendChild(e){this.children.push(e)}focus(){}scrollIntoView(){}scrollTo(){}showModal(){this.open=true}close(){this.open=false;this.handlers.close?.()}click(){if(!this.disabled){assert.equal(typeof this.onclick,'function','missing click '+this.id);this.onclick()}}
}
for(const x of html.split('<script>')[0].matchAll(/\bid="([^"]+)"/g)){assert(!els.has(x[1]),'Duplicate id '+x[1]);els.set(x[1],new Element(x[1]))}
const document={documentElement:new Element('root'),getElementById:id=>dynamic.get(id)||els.get(id)||null,createElement:()=>new Element(),activeElement:new Element('active'),addEventListener(){}};
const ctx=vm.createContext({document,window:{scrollTo(){}},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},console,setTimeout:()=>1,clearTimeout(){}});vm.runInContext(src,ctx,{filename:'index.html'});
const run=s=>vm.runInContext(s,ctx),el=id=>document.getElementById(id),click=id=>el(id).click();const name=run('guideConfig.name');

// The direct entry opens the initial guide and initializes the correct game state.
const initialState=run('JSON.stringify(state)');
const keys=run("typeof legacyKey!=='undefined'?[key,legacyKey]:typeof STORE!=='undefined'?[STORE]:[storeKey]");
storage.set('unrelated-game-save','must survive');
click('start-direct');assert(el('guide-modal').open);assert(!el('game').hidden);click('guide-primary');
assert.equal(run('JSON.stringify(state)'),initialState);
assert(storage.has(keys[0]));
// Set a genuine saved checkpoint; canceling reset must not change anything.
run("if (typeof state.items!=='undefined') {state.trust=2;} else if(typeof state.hints==='number'){state.hints=3;} else {state.phase=1;} save()");
if(keys.length>1)storage.set(keys[1],storage.get(keys[0]));
const checkpoint=run('JSON.stringify(state)'),entries=JSON.stringify([...storage]);
click('reset-game');assert(el('session-dialog').open);
click('session-cancel');assert(!el('session-dialog').open);assert.equal(run('JSON.stringify(state)'),checkpoint);assert.equal(JSON.stringify([...storage]),entries);
click('reset-game');click('session-confirm');
assert(!el('session-dialog').open);assert(el('game').hidden);assert(!el('landing').hidden);assert(el('resume').hidden);assert(!el('reset-status').hidden);
assert.equal(run('JSON.stringify(state)'),initialState);assert(!run('playing'));
for(const k of keys)assert(!storage.has(k),k);
assert.equal(storage.get('unrelated-game-save'),'must survive');
// Reset from landing also works. A fresh start saves a fresh state.
click('reset-start');click('session-confirm');click('start-direct');assert(el('guide-modal').open);click('guide-primary');
assert.equal(run('JSON.stringify(state)'),initialState);assert(storage.has(keys[0]));
// A stored game triggers a confirmation instead of silently overwriting.
el('game').hidden=true;el('landing').hidden=false;run('playing=false');
const saved=storage.get(keys[0]);click('start-direct');assert(el('session-dialog').open);click('session-cancel');assert.equal(storage.get(keys[0]),saved);
click('start-direct');click('session-confirm');assert(el('guide-modal').open);click('guide-primary');assert(!el('game').hidden);
assert.equal(run('JSON.stringify(state)'),initialState);
console.log('PASS '+name+': direct start, confirmation, cancel, isolated reset from both screens, legacy key deletion, fresh start and saved-game guard (simulated DOM).');
