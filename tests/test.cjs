const fs=require("fs"),vm=require("vm"),assert=require("node:assert/strict"),path=require("path");
const targets=process.argv[2]?[process.argv[2]]:["ASEBEIA_Plires_Paichnidi.html","MIASMA_Plires_Paichnidi.html"];
function setup(filename,store=new Map(),storageFailure=false,fullscreen=true){
 const html=fs.readFileSync(filename,"utf8");
 const src=html.match(/<script>([\s\S]*?)<\/script>/)[1],dom=new Map(),docEvents={};
 class Element{
  constructor(id){this.id=id;this.hidden=false;this.disabled=false;this.open=false;this.isConnected=true;this.style={};this.handlers={};this.attrs={};this.textContent="";this.innerHTML="";this.src="";}
  addEventListener(name,fn){this.handlers[name]=fn;}
  setAttribute(a,b){this.attrs[a]=b;}
  removeAttribute(a){delete this.attrs[a];if(a==="open")this.open=false;}
  showModal(){this.open=true;}
  close(){this.open=false;this.handlers.close?.();}
  focus(){} scrollTo(){} scrollIntoView(){}
  click(){if(!this.disabled){assert.equal(typeof this.onclick,"function","Missing onclick for "+this.id);return this.onclick();}}
 }
 for(const m of html.split("<script>")[0].matchAll(/\bid="([^"]+)"/g)){assert(!dom.has(m[1]),"Duplicate ID "+m[1]);dom.set(m[1],new Element(m[1]));}
 const document={documentElement:new Element("root"),activeElement:new Element("active"),getElementById:id=>dom.get(id),addEventListener:(event,fn)=>docEvents[event]=fn,fullscreenEnabled:fullscreen,fullscreenElement:null};
 if(fullscreen){
  document.documentElement.requestFullscreen=async()=>{document.fullscreenElement=document.documentElement;docEvents.fullscreenchange?.();};
  document.exitFullscreen=async()=>{document.fullscreenElement=null;docEvents.fullscreenchange?.();};
 }
 const ctx=vm.createContext({document,window:{scrollTo(){},matchMedia:()=>({matches:true,addEventListener(){}})},localStorage:{getItem:k=>{if(storageFailure)throw Error("denied");return store.get(k)||null;},setItem:(k,v)=>{if(storageFailure)throw Error("denied");store.set(k,v);}},console});
 vm.runInContext(src,ctx,{filename});
 const raw=id=>document.getElementById(id);
 function event(id,key,value){
  let el=raw(id),buttons=[...el.innerHTML.matchAll(/<button\b[^>]*>/g)].map(x=>x[0]);
  const match=buttons.find(btn=>btn.includes("data-"+key+'="'+value+'"'));
  assert(match,"Missing "+key+"="+value+" in "+id);
  const target={dataset:{[key]:value},disabled:/\sdisabled(?:\s|>)/.test(match),closest(sel){return sel==="[data-"+key+"]"?this:null}};
  if(!target.disabled)el.handlers.click({target});
  return !target.disabled;
 }
 const evaluate=e=>vm.runInContext(e,ctx);
 const data=e=>JSON.parse(JSON.stringify(evaluate(e)));
 return {raw,click:id=>raw(id).click(),act:v=>event("modal-body","action",v),spot:id=>event("hotspots","spot",id),mobile:id=>event("spot-list","spot",id),location:id=>event("locations","loc",id),clue:id=>event("items","clue",id),check:(e,msg)=>assert(evaluate(e),msg||e),data,store,html,src,document};
}
const ANSWERS={
 asebeia:[{type:"classify",ans:[0,1,2],conclusion:1},{type:"compare",ans:[0,1],conclusion:1},{type:"match",ans:1,conclusion:0},{type:"order",ans:[2,3,0,1],conclusion:2},{type:"compare",ans:[1,3],conclusion:1}],
 miasma:[{type:"match",ans:1,conclusion:0},{type:"compare",ans:[1,2],conclusion:0},{type:"classify",ans:[0,1,2],conclusion:1},{type:"order",ans:[2,1,0],conclusion:1},{type:"compare",ans:[0,2],conclusion:2}]
};
function begin(a){
 a.click("new");assert(a.raw("modal").open);
 assert(a.raw("modal-body").innerHTML.includes("Τα αρχαιολογικά ευρήματα"));
 a.act("brief");a.act("begin");assert(a.raw("guide-modal").open);a.click("guide-sample");a.click("guide-sample-save");assert(!a.raw("guide-sample-saved").hidden);a.check("state.clues.length===0");a.click("guide-primary");a.check("playing&&state.clues.length===0&&state.chapter===0");
 assert(a.raw("landing").hidden);assert(!a.raw("game").hidden);
 assert(a.raw("board").disabled);
 a.click("hint");assert(!a.raw("hint-box").hidden);assert(a.raw("hint-box").textContent.includes("1 από 3"));a.click("hint");assert(a.raw("hint-box").textContent.includes("2 από 3"));a.click("hint");assert(a.raw("hint-box").textContent.includes("3 από 3"));a.click("hint");assert(a.raw("hint-box").hidden);
 a.click("glossary");assert(a.raw("modal-title").textContent==="Λεξιλόγιο");a.act("journal");a.act("close");
 a.click("research-jump");a.click("scene-jump");
}
function get(a,s,mobile=false,badDialogue=false){
 (mobile?a.mobile:a.spot)(s.id);
 if(s.dialogue){
  if(badDialogue){
   a.act("dialogue:"+s.id+":0");a.check("state.trust["+JSON.stringify(s.id)+"]===-1&&!has("+JSON.stringify(s.id)+")");
   a.act("close");a.mobile(s.id);a.act("repair:"+s.id);
  }else a.act("dialogue:"+s.id+":1");
  a.check("state.trust["+JSON.stringify(s.id)+"]===1");
 }
 a.act("close");a.check("has("+JSON.stringify(s.id)+")");
}
function collect(a,reverse=false){
 const scenes=a.data("current().scenes");
 assert(!a.location(scenes[1].id));
 const first=reverse?[...scenes[0].spots].reverse():scenes[0].spots;
 first.forEach((s,i)=>get(a,s,i%2===0,reverse));
 assert(a.location(scenes[1].id));
 const second=reverse?[...scenes[1].spots].reverse():scenes[1].spots;
 second.forEach((s,i)=>get(a,s,i%2===0,reverse));
 a.check("ready()");assert(!a.raw("board").disabled);
 a.clue(second[0].id);a.act("close");a.click("journal");assert(a.raw("modal-body").innerHTML.includes("Κεφάλαιο"));a.act("close");
}
function solve(a,key,c,viaNext=false){
 const plan=ANSWERS[key][c],p=a.data("current().puzzle");assert.equal(p.type,plan.type);
 a.click(viaNext?"next-step":"board");
 if(plan.type==="classify"){
  plan.ans.forEach((answer,i)=>{
   a.act("classify:"+i+":"+((answer+1)%3));a.check("state.correct.length==="+i);
   a.act("classify:"+i+":"+answer);a.check("state.correct.length==="+(i+1));a.act("puzzle");
  });
 }else if(plan.type==="match"){
  a.act("match:"+((plan.ans+1)%3));a.check("!state.matched");
  a.act("match:"+plan.ans);a.check("state.matched");a.act("puzzle");
 }else{
  const wrong=plan.type==="order"?[...plan.ans].reverse():[...plan.ans.slice(0,-1),p.options.findIndex((_,i)=>!plan.ans.includes(i))];
  for(const i of wrong)a.act("pick:"+i);
  a.act("check-picks");a.check("!state.matched");a.act("clear-picks");
  for(const i of plan.ans)a.act("pick:"+i);
  // Toggle chosen item off and add again in the same position (only comparison).
  if(plan.type==="compare"){a.act("pick:"+plan.ans[1]);a.act("pick:"+plan.ans[1]);}
  a.act("check-picks");a.check("state.matched");a.act("puzzle");
 }
 a.act("conclude:"+((plan.conclusion+1)%3));a.check("!state.conclusion");
 a.act("conclude:"+plan.conclusion);a.check("state.conclusion");
 if(c!==4){a.check("!state.done");assert(a.raw("modal-body").innerHTML.includes("Επόμενο κεφάλαιο"));}
 else assert(a.raw("modal-title").textContent==="Η τελική απόφαση");
}
async function route(filename,ending,reverse,fail=false){
 let a=setup(filename,new Map(),fail,!fail);const key=a.data("GAME.key");
 assert.equal(a.data("CHAPTERS.length"),5);assert.equal(a.data("ENDINGS.length"),3);
 assert.equal(a.data("allSpots.length"),30);assert.equal(a.data("new Set(allSpots.map(s=>s.id)).size"),30);
 begin(a);assert.match(a.html,/<section class="scene-points" id="scene-points"/);assert(!a.html.includes('<details class="scene-points"'));
 if(!fail){await a.click("full-screen");assert(a.document.fullscreenElement);await a.click("full-screen");assert(!a.document.fullscreenElement);}
 for(let c=0;c<5;c++){
  a.check("state.chapter==="+c);collect(a,reverse);
  if(!fail){const re=setup(filename,a.store);assert(!re.raw("resume").hidden);re.click("resume");re.check("ready()&&state.chapter==="+c);a=re;}
  solve(a,key,c);
  if(c!==4){
   if(!fail){const re=setup(filename,a.store);re.click("resume");re.check("state.chapter==="+c+"&&state.conclusion");a=re;}
   a.act("next");a.check("state.chapter==="+(c+1)+"&&!state.conclusion&&!state.matched");a.act("close");
  }
 }
 a.act("ending:"+ending);a.check("state.done&&state.ending==="+JSON.stringify(ending));
 assert(a.raw("modal-body").innerHTML.includes("Ιστορία και μυθοπλασία"));
 if(!fail){const re=setup(filename,a.store);re.click("resume");re.check("state.done&&state.ending==="+JSON.stringify(ending));a=re;}
 a.act("rethink");a.act("ending:"+(ending==="truth"?"blame":"truth"));a.check("state.done");
 a.act("journal");assert(a.raw("modal-body").innerHTML.includes("30 από 30"));a.act("close");a.click("board");a.act("home");
 a.click("new");a.act("history-start");a.act("brief");a.act("begin");a.check("state.chapter===0&&!state.done&&state.clues.length===0");
 if(fail)assert(a.raw("save-status").textContent.includes("δεν είναι διαθέσιμη"));
 assert.equal((a.src.match(/data:image\/webp;base64,/g)||[]).length,6);
 assert.equal((a.html.match(/Παναγιώτης Δόμβρος, Εκπαιδευτικός – Θεατρολόγος, Επιμορφωτής ΤΠΕ, Διευθυντής 1ου Γυμνασίου Πυλαίας/g)||[]).length,2);
 assert.equal((a.html.match(/ΣΚΙΕΣ ΤΗΣ ΕΛΛΑΔΑΣ — Shadows of Hellas/g)||[]).length,3);
 assert(!a.html.includes("Ιστορική μυθοπλασία · Χωρίς μάχες"));
 assert(!/__([A-Z]+)__/.test(a.html));
 assert(!a.html.includes("Το δοκιμαστικό παιχνίδι ολοκληρώνεται εδώ"));
 console.log("PASS",key,ending,"5 chapters, 30 clues, alternate order="+reverse+", storage unavailable="+fail+", retries, save/resume, next, rethink, reset");
}
function verifyMarkers(a){
 const scene=[...a.raw('hotspots').innerHTML.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)];
 const list=[...a.raw('spot-list').innerHTML.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)];
 assert.equal(scene.length,list.length);assert(scene.length>0);
 let target=null,listed=null;
 for(let i=0;i<scene.length;i++){
  const n=String(i+1),attr='data-marker="'+n+'"';
  assert(scene[i][1].includes(attr)&&list[i][1].includes(attr),'marker number corresponds to list');
  assert.match(scene[i][2],new RegExp('^<span class="(?:spot-index|num)" aria-hidden="true">'+n+'</span>$'));
  if(scene[i][1].includes('next-target')){assert(!target);target=n;}
  if(list[i][1].includes('next-target')){assert(!listed);listed=n;}
 }
 assert.equal(target,listed);
 const label=a.raw('next-step').textContent;
 if(target)assert(label.startsWith('Σημείο '+target+' · '));
 else assert(!label.startsWith('Σημείο '));
}
// Successive next-step actions and real save/reload at 5/6 in EVERY chapter.
async function guidedRoute(filename){
 let a=setup(filename);const key=a.data("GAME.key");assert(!/AudioContext|createOscillator|createBufferSource|id="(?:sound|audio)"/.test(a.html));
 a.click("start-direct");a.click("guide-primary");
 for(let c=0;c<5;c++){
  a.check("state.chapter==="+c);
  let attempts=0,reloaded=false;
  while(!a.data("ready()")){
   assert(++attempts<20,"guided route stuck");verifyMarkers(a);
   const before=a.data("state.clues.length"),scene=a.data("sceneOf(state.location)"),s=scene.spots.find(s=>!a.data("has("+JSON.stringify(s.id)+")"));
   if(s){
    a.click("next-step");assert(a.raw("modal").open,"next did not open point");
    if(s.dialogue){
     // An incorrect dialogue does not count: close and let the next button reopen repair.
     a.act("dialogue:"+s.id+":0");a.check("state.clues.length==="+before);
     a.act("close");a.click("next-step");a.act("repair:"+s.id);
    }
    a.act("close");a.check("state.clues.length==="+(before+1));
   }else{
    a.click("next-step");a.check("state.location!=="+JSON.stringify(scene.id));a.check("state.clues.length==="+before);
   }
   if(!reloaded&&a.data("currentSpots().filter(s=>has(s.id)).length")===5){
    const previousLabel=a.raw("next-step").textContent;
    a=setup(filename,a.store);a.click("resume");a.check("state.chapter==="+c+"&&!ready()");
    assert.equal(a.raw("next-progress").textContent,"5/6 στοιχεία");
    assert.equal(a.raw("next-step").textContent,previousLabel);
    reloaded=true;
   }
  }
  verifyMarkers(a);assert(reloaded);assert.equal(a.raw("next-progress").textContent,"6/6 στοιχεία");
  solve(a,key,c,true);
  a.click("modal-close");a.click("next-step");
  if(c!==4){a.act("next");a.act("close");}else{a.act("ending:truth");a.check("state.done&&state.ending==='truth'");}
  console.log("PASS next-step + 5/6 saved state",key,"chapter",c+1);
 }
}
(async()=>{for(const f of targets){for(const [ending,reverse] of [["truth",false],["silence",true],["blame",false]])await route(f,ending,reverse);await route(f,"truth",true,true);await guidedRoute(f);}})().catch(err=>{console.error(err);process.exit(1)});
