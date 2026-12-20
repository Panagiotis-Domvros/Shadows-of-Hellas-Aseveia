"use strict";
const $=id=>document.getElementById(id);
const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const allSpots=CHAPTERS.flatMap(c=>c.scenes.flatMap(s=>s.spots));
const storeKey="shadows-of-hellas-"+GAME.key+"-full-v1";
const fresh=()=>({version:1,chapter:0,location:CHAPTERS[0].start,clues:[],correct:[],matched:false,selection:[],conclusion:false,done:false,ending:null,trust:{},hints:0});
let state=fresh(), playing=false, modalMode="", storageWorks=true, lastFocus=null,activeDialogue=null;
const current=()=>CHAPTERS[state.chapter];
const currentSpots=()=>current().scenes.flatMap(s=>s.spots);
const sceneOf=id=>current().scenes.find(s=>s.id===id);
const spotOf=id=>allSpots.find(s=>s.id===id);
const has=id=>state.clues.includes(id);
const unlocked=s=>!!s&&(!s.lock||s.lock.every(has));
const ready=()=>currentSpots().every(s=>has(s.id));
const mainSolved=()=>current().puzzle.type==="classify"?state.correct.length===current().puzzle.cards.length:state.matched;
const lastChapter=()=>state.chapter===CHAPTERS.length-1;
function restore(){
 try{
  const raw=localStorage.getItem(storeKey); if(!raw)return null;
  const obj=JSON.parse(raw); if(obj.version!==1||!Array.isArray(obj.clues))return null;
  const r=fresh();
  r.clues=Array.from(new Set(obj.clues.filter(x=>spotOf(x))));
  const target=Number.isInteger(obj.chapter)?Math.max(0,Math.min(CHAPTERS.length-1,obj.chapter)):0;
  let c=0;
  while(c<target&&CHAPTERS[c].scenes.flatMap(s=>s.spots).every(s=>r.clues.includes(s.id)))c++;
  r.chapter=c;
  const ch=CHAPTERS[c],ids=CHAPTERS.slice(0,c+1).flatMap(x=>x.scenes.flatMap(s=>s.spots.map(p=>p.id)));
  r.clues=r.clues.filter(id=>ids.includes(id));
  for(const s of allSpots.filter(s=>s.dialogue&&ids.includes(s.id))){
   if(r.clues.includes(s.id))r.trust[s.id]=1;
   else if(obj.trust&&obj.trust[s.id]===-1)r.trust[s.id]=-1;
  }
  const sc=ch.scenes.find(s=>s.id===obj.location);
  r.location=sc&&(!sc.lock||sc.lock.every(id=>r.clues.includes(id)))?sc.id:ch.start;
  const p=ch.puzzle,valid=c===target&&ch.scenes.flatMap(s=>s.spots).every(s=>r.clues.includes(s.id));
  if(valid){
   if(p.type==="classify"&&Array.isArray(obj.correct))r.correct=Array.from(new Set(obj.correct.filter(x=>Number.isInteger(x)&&x>=0&&x<p.cards.length)));
   if(p.type!=="classify")r.matched=obj.matched===true;
   if(["compare","order"].includes(p.type)&&Array.isArray(obj.selection))r.selection=Array.from(new Set(obj.selection.filter(x=>Number.isInteger(x)&&x>=0&&x<p.options.length))).slice(0,p.answer.length);
   const solved=p.type==="classify"?r.correct.length===p.cards.length:r.matched;
   r.conclusion=solved&&obj.conclusion===true;
   if(c===CHAPTERS.length-1&&r.conclusion&&obj.done===true&&ENDINGS.some(e=>e.id===obj.ending)){r.done=true;r.ending=obj.ending;}
  }
  r.hints=Number.isInteger(obj.hints)?Math.max(0,Math.min(obj.hints,999)):0;
  return r;
 }catch(_){storageWorks=false;return null;}
}
function save(){
 if(playing){try{localStorage.setItem(storeKey,JSON.stringify(state));storageWorks=true;}catch(_){storageWorks=false;}}
 $("save-status").textContent=storageWorks?"Η πρόοδος αποθηκεύεται στη συσκευή.":"Η αποθήκευση δεν είναι διαθέσιμη εδώ. Μπορείς να συνεχίσεις όσο η σελίδα παραμένει ανοιχτή.";
}
function syncResume(){
 $("resume").hidden=!(playing||restore());
}
function button(label,act,cls="",disabled=false){
 return '<button type="button" class="'+cls+'" data-action="'+esc(act)+'"'+(disabled?' disabled':'')+'>'+esc(label)+'</button>';
}
const actionRow=(...buttons)=>'<div class="modal-actions">'+buttons.join('')+'</div>';
function openModal(title,body,mode){
 const d=$("modal");
 const wasOpen=d.open;
 if(!wasOpen)lastFocus=document.activeElement;
 modalMode=mode||"generic";$("modal-title").textContent=title;$("modal-body").innerHTML=body;
 if(!wasOpen){if(typeof d.showModal==="function")d.showModal();else d.setAttribute("open","");}
 $("modal-title").focus?.({preventScroll:true});
 if(typeof d.scrollTo==="function")d.scrollTo({top:0});
}
function closeModal(){
 const d=$("modal");if(d.open&&typeof d.close==="function")d.close();else d.removeAttribute("open");
 modalMode="";
}
function resetGame(){
 $("reset-status").hidden=true;guidedHintContext="";state=fresh();playing=true;closeModal();$("landing").hidden=true;$("game").hidden=false;
 $("hint-box").hidden=true;$("hint").setAttribute("aria-expanded","false");
 render();save();if(typeof window.scrollTo==="function")window.scrollTo(0,0);
 $("chapter-title").focus?.({preventScroll:true});
}
function resumeGame(){
 $("reset-status").hidden=true;const s=restore();if(s)state=s;else if(!playing)return;
 playing=true;closeModal();$("landing").hidden=true;$("game").hidden=false;render();save();
 if(state.conclusion)showComplete();
}
function home(){
 save();closeModal();$("game").hidden=true;$("landing").hidden=false;
 syncResume();if(typeof window.scrollTo==="function")window.scrollTo(0,0);$("resume").hidden?$("new").focus?.():$("resume").focus?.();
}
function history(begin=false){
 const h=GAME.history;
 const artifacts=h.artifacts.map(a=>'<article class="source-card"><h3>'+esc(a.title)+'</h3><p>'+esc(a.desc)+'</p><a href="'+esc(a.url)+'" target="_blank" rel="noopener noreferrer">Δες το πραγματικό εύρημα</a></article>').join("");
 openModal("Ιστορικός πρόλογος",
 '<p class="kicker">'+esc(GAME.setting)+'</p><p>'+esc(h.lead)+'</p><p>'+esc(h.context)+'</p><h3>Τα αρχαιολογικά ευρήματα</h3>'+artifacts+
 '<div class="source-card"><h3>Ιστορική πηγή</h3><a href="'+esc(h.primary.url)+'" target="_blank" rel="noopener noreferrer">'+esc(h.primary.title)+'</a></div>'+
 '<div class="clue-callout"><strong>Τι είναι πραγματικό και τι επινοημένο;</strong><p>'+esc(h.distinction)+'</p></div>'+
 actionRow(button(begin?"Συνέχεια στην ιστορία":"Κλείσιμο",begin?"brief":"close",begin?"primary":"quiet")),"history");
}
function showBrief(){
 openModal("Η αποστολή σου",'<p>'+esc(GAME.brief)+'</p><p class="clue-callout">Επίλεξε τα αριθμημένα σημεία πάνω στην εικόνα ή από τη λίστα εξερεύνησης. Κάθε νέο στοιχείο καταγράφεται στο ημερολόγιο.</p>'+actionRow(button("Πίσω στον πρόλογο","history-start"),button("Ξεκίνα την έρευνα","begin","primary")),"brief");
}
function showNew(){
 if(playing||restore())openModal("Νέα ιστορία;",'<p>Αν ξεκινήσεις νέα ιστορία, η προηγούμενη πρόοδος θα αντικατασταθεί όταν αρχίσει το κεφάλαιο.</p>'+actionRow(button("Ακύρωση","close"),button("Νέα ιστορία","history-start","primary")),"reset");
 else history(true);
}
// Prefer an unexamined point in the current scene, then a different unlocked scene.
function nextExploration(){
 const ch=current();
 if(ready())return {label:state.done?'Δες την κατάληξη':state.conclusion?(lastChapter()?'Η τελική απόφαση':'Επόμενο κεφάλαιο'):mainSolved()?'Έλεγξε το συμπέρασμα':'Άνοιγμα γρίφου',run:showPuzzle};
 const scene=sceneOf(state.location);
 const here=scene?.spots.find(s=>!has(s.id));
 if(here)return {label:(here.dialogue?'Μίλησε: ':'Εξέτασε: ')+here.name,spot:here.id,run:()=>inspect(here.id)};
 const target=ch.scenes.find(s=>unlocked(s)&&s.spots.some(p=>!has(p.id)));
 if(target)return {label:'Πήγαινε: '+target.title,run:()=>go(target.id)};
 return {label:'Δες την υπόδειξη',run:showHint};
}
function renderNextExploration(n,total){
 $('next-progress').textContent=state.done?'Ολοκληρώθηκε':n+'/'+total+' στοιχεία';
 const next=nextExploration(),index=sceneOf(state.location).spots.findIndex(s=>s.id===next.spot),label=index>=0?'Σημείο '+(index+1)+' · '+next.label:next.label;$('next-step').textContent=label;$('next-step').setAttribute('aria-label','Συνέχεια έρευνας: '+label);
}
$('next-step').onclick=()=>{if(playing)nextExploration().run()};
function render(){
 const ch=current(),scene=sceneOf(state.location)||ch.scenes[0],target=nextExploration().spot;resetGuidedHints(hintContext());
 $("chapter-label").textContent="ΚΕΦΑΛΑΙΟ "+roman[state.chapter]+" ΑΠΟ V";$("chapter-title").textContent=ch.title;
 $("chapter-progress").textContent=(state.done?"5/5 κεφάλαια":(state.chapter+(state.conclusion?1:0))+"/5 κεφάλαια ολοκληρωμένα");
 $("scene-photo").src=ASSETS[scene.asset];$("scene-photo").alt=scene.alt;
 $("scene-name").textContent=scene.title;$("scene-note").textContent=scene.note;$("time").textContent=scene.time;
 $("hotspots").innerHTML=scene.spots.map((s,i)=>{
  const seen=has(s.id),edge=s.x>=72?"right":s.x<=25?"left":"middle";
  return '<button type="button" class="hotspot'+(seen?' seen':'')+(s.id===target?' next-target':'')+'" data-marker="'+(i+1)+'" data-spot="'+esc(s.id)+'" data-edge="'+edge+'" style="left:'+s.x+'%;top:'+s.y+'%" aria-label="Σημείο '+(i+1)+': '+esc(s.name+(seen?" — εξετάστηκε":""))+'"><span class="num" aria-hidden="true">'+(i+1)+'</span></button>';
 }).join("");
 $("spot-list").innerHTML=scene.spots.map((s,i)=>'<button type="button" class="'+(has(s.id)?'seen':'')+(s.id===target?' next-target':'')+'" data-marker="'+(i+1)+'" data-spot="'+esc(s.id)+'" aria-label="Σημείο '+(i+1)+': '+esc(s.name+(has(s.id)?' — εξετάστηκε':''))+'"><span class="num" aria-hidden="true">'+(i+1)+'</span><span class="point-name">'+esc(s.name)+'</span></button>').join("");
 $("locations").innerHTML=ch.scenes.map(s=>{
  const locked=!unlocked(s),current=s.id===scene.id;
  return '<button type="button" data-loc="'+s.id+'"'+(current?' aria-current="location"':'')+(locked?' disabled':'')+'>'+esc(s.title)+(locked?' · κλειστό':'')+'</button>';
 }).join("");
 const currentIds=currentSpots().map(s=>s.id),found=state.clues.filter(id=>currentIds.includes(id)),n=found.length,total=currentIds.length;
 $("progress-count").textContent=n+"/"+total+" στοιχεία";$("progress-fill").style.width=(n/total*100)+"%";
 $("research-jump").textContent="Η έρευνα · "+n+"/"+total+" στοιχεία";
 $("items").innerHTML=n?found.map(id=>{const s=spotOf(id);return '<button class="item" type="button" data-clue="'+esc(id)+'"><strong>'+esc(s.name)+'</strong><span>'+esc(s.clue)+'</span></button>';}).join(""):'<p class="empty">Δεν έχεις καταγράψει ακόμα κάποιο στοιχείο στο κεφάλαιο.</p>';
 renderNextExploration(n,total);
 $("board").disabled=!ready();
 $("board").textContent=state.done?"Η κατάληξή σου":state.conclusion?(lastChapter()?"Η τελική απόφαση":"Επόμενο κεφάλαιο"):ch.puzzle.title;
 $("goal").textContent=state.done?"Η ιστορία ολοκληρώθηκε.":state.conclusion?"Ολοκλήρωσες το κεφάλαιο.":ready()?"Συγκέντρωσες τα απαραίτητα στοιχεία. Ήρθε η ώρα να τα εξετάσεις.":ch.goal;
 $("save-status").textContent=storageWorks?"Η πρόοδος αποθηκεύεται στη συσκευή.":"Η αποθήκευση δεν είναι διαθέσιμη εδώ.";
}
function record(id){
 if(!has(id)){state.clues.push(id);render();save();}
}
function inspect(id){
 const s=spotOf(id);const scene=sceneOf(state.location);
 if(!playing||!s||!scene.spots.some(p=>p.id===id))return;
 if(s.dialogue){showDialogue(s.id);return;}
 openModal(s.title,'<p>'+esc(s.body)+'</p><div class="clue-callout"><strong>Στοιχείο στο ημερολόγιο</strong><p>'+esc(s.clue)+'</p></div>'+actionRow(button("Συνέχεια στην έρευνα","close","primary")),"spot");
 record(id);
}
function showDialogue(id,repaired=false){
 const s=spotOf(id);if(!s||!s.dialogue||!sceneOf(state.location)?.spots.some(p=>p.id===id))return;
 activeDialogue=id;
 if(state.trust[id]===1||repaired){
  openModal(s.title,'<p>'+esc(s.choices[1].response)+'</p><div class="clue-callout"><strong>Στοιχείο στο ημερολόγιο</strong><p>'+esc(s.clue)+'</p></div>'+actionRow(button("Συνέχεια στην έρευνα","close","primary")),"dialogue");
  state.trust[id]=1;record(id);save();return;
 }
 if(state.trust[id]===-1){
  openModal(s.title,'<p>'+esc(s.choices[0].response)+'</p><div class="feedback retry">Η βιαστική κατηγορία δυσκολεύει τη συζήτηση. Μπορείς να ξαναπροσπαθήσεις.</div><div class="choices">'+button(s.repair,"repair:"+id,"primary")+'</div>'+actionRow(button("Φύγε προς το παρόν","close","quiet")),"dialogue");
  return;
 }
 openModal(s.title,'<p>'+esc(s.body)+'</p><div class="choices">'+s.choices.map((c,i)=>button(c.text,"dialogue:"+id+":"+i)).join("")+'</div>',"dialogue");
}
function dialogueChoice(id,i){
 if(modalMode!=="dialogue"||activeDialogue!==id||!sceneOf(state.location)?.spots.some(p=>p.id===id&&p.dialogue))return;
 if(i===1){state.trust[id]=1;showDialogue(id,true);}
 else if(i===0&&state.trust[id]!==1){state.trust[id]=-1;save();showDialogue(id);}
}
function showJournal(){
 const sections=CHAPTERS.slice(0,state.chapter+1).map((ch,i)=>{
  const clues=ch.scenes.flatMap(s=>s.spots).filter(s=>has(s.id)).map(s=>'<article class="source-card"><h3>'+esc(s.name)+'</h3><p>'+esc(s.clue)+'</p></article>').join("");
  return '<details class="journal-chapter"'+(i===state.chapter?' open':'')+'><summary>Κεφάλαιο '+roman[i]+' · '+esc(ch.title)+'</summary><div class="journal-entries">'+(clues||'<p class="empty">Δεν έχεις καταγράψει ακόμη στοιχείο.</p>')+'</div></details>';
 }).join("");
 openModal("Ημερολόγιο έρευνας",'<p>'+state.clues.length+' από '+allSpots.length+' στοιχεία έχουν καταγραφεί σε όλη την ιστορία.</p>'+sections+actionRow(button("Λεξιλόγιο","glossary"),button("Ιστορικός πρόλογος","history"),button("Πίσω στην έρευνα","close","primary")),"journal");
}
function showGlossary(){
 const defs=GLOSSARY.map(([term,meaning])=>'<article class="source-card"><h3>'+esc(term)+'</h3><p>'+esc(meaning)+'</p></article>').join("");
 openModal("Λεξιλόγιο",defs+actionRow(button("Επιστροφή στο ημερολόγιο","journal","primary")),"glossary");
}
function detail(id){const s=spotOf(id);if(s&&has(id))openModal(s.name,'<div class="clue-callout">'+esc(s.clue)+'</div>'+actionRow(button("Κλείσιμο","close","primary")),"detail");}
function go(id){
 const scene=sceneOf(id);if(!playing||!unlocked(scene))return;state.location=id;render();save();$("stage").focus?.({preventScroll:true});
}
function hintContext(){return state.chapter+'|'+state.location+'|'+unlocked(current().scenes[1])+'|'+ready()+'|'+state.conclusion+'|'+state.done;}
function showHint(){
 const steps=state.done?['Η ιστορία ολοκληρώθηκε. Μπορείς να ξαναδιαβάσεις το ημερολόγιο.']:state.conclusion?['Το κεφάλαιο ολοκληρώθηκε. Πάτησε το κουμπί συνέχειας.']:!ready()?['Κοίτα τα σημεία που δεν έχουν ακόμη την ένδειξη «εξετάστηκε».','Αν μια τοποθεσία είναι κλειστή, εξερεύνησε πρώτα τις διαθέσιμες. Στους διαλόγους, άκου προσεκτικά τις απαντήσεις.','Δες την ενότητα «Η έρευνα», διάβασε όσα έχεις ήδη στο ημερολόγιο και επέστρεψε στα σημεία που δεν έχεις εξετάσει.']:puzzleHints(current().puzzle.type);
 showGuidedHint(hintContext(),steps);if(!$('hint-box').hidden){state.hints++;save();}
}
function puzzleFeedback(text,good){return '<div class="feedback '+(good?"good":"retry")+'" role="status">'+esc(text)+'</div>';}
function showClassify(wrong=false){
 const p=current().puzzle;const i=p.cards.findIndex((_,n)=>!state.correct.includes(n));
 if(i<0){showConclusion();return;}
 const c=p.cards[i];
 openModal(p.title,'<p class="puzzle-progress">Μαρτυρία '+(i+1)+' από '+p.cards.length+'</p><p>'+esc(p.intro)+'</p><p class="quote">'+esc(c.text)+'</p>'+
 '<div class="choices">'+p.options.map((o,n)=>button(o,"classify:"+i+":"+n)).join("")+'</div>'+
 (wrong?puzzleFeedback("Όχι ακόμα. Σκέψου αν η πληροφορία προκύπτει από προσωπική παρατήρηση, από κάτι που άκουσε κάποιος ή από συμπέρασμα.",false):""),"classify");
}
function classify(i,answer){
 const p=current().puzzle;if(p.type!=="classify"||!ready()||modalMode!=="classify")return;
 if(p.cards.findIndex((_,n)=>!state.correct.includes(n))!==i)return;
 const c=p.cards[i];if(c.answer!==answer){showClassify(true);return;}
 state.correct.push(i);save();
 openModal(p.title,'<p class="puzzle-progress">Μαρτυρία '+(i+1)+' από '+p.cards.length+'</p><p class="quote">'+esc(c.text)+'</p>'+puzzleFeedback("Σωστά. "+c.help,true)+actionRow(button("Συνέχεια","puzzle","primary")),"puzzle-feedback");
}
const fragment=(name)=>'<span class="frag frag-'+name+(current().puzzle.material==="marble"?" marble":"")+'" aria-hidden="true"></span>';
function showMatch(wrong=-1){
 const p=current().puzzle;
 if(state.matched){showConclusion();return;}
 const labels=["Α","Β","Γ"];
 openModal(p.title,'<p>'+esc(p.intro)+'</p><div class="fragments"><div class="fragment-show">'+fragment("left")+'<p class="fragment-label"><strong>'+(p.material==="marble"?"Επίμαχο μαρμάρινο θραύσμα":"Θραύσμα από την αυλή")+'</strong><br>Σπασμένη δεξιά άκρη, δύο γραμμές</p></div><div class="fragment-options">'+p.options.map((o,i)=>'<button type="button" data-action="match:'+i+'" class="'+(wrong===i?'wrong':'')+'" aria-label="'+esc(o)+'">'+fragment(["a","b","c"][i])+'<b>'+labels[i]+'</b><small>'+esc(o.slice(4))+'</small></button>').join("")+'</div></div>'+
 '<p class="empty">Σχηματική απεικόνιση των επινοημένων αντικειμένων του παιχνιδιού.</p>'+(wrong>=0?puzzleFeedback("Δεν εφαρμόζουν ακριβώς. Κοίτα το περίγραμμα και τη συνέχεια των γραμμών.",false):""),"match");
}
function match(answer){
 const p=current().puzzle;if(p.type!=="match"||!ready()||modalMode!=="match"||state.matched)return;
 if(answer!==p.answer){showMatch(answer);return;}
 state.matched=true;save();
 openModal(p.title,'<div class="fragment-show fit-demo" aria-label="Τα δύο θραύσματα ενώθηκαν">'+fragment("left")+fragment("b")+'</div>'+puzzleFeedback(p.success,true)+actionRow(button("Συνέχεια","puzzle","primary")),"puzzle-feedback");
}
function showConclusion(wrong=false){
 if(!ready()||!mainSolved())return;
 if(state.conclusion){showComplete();return;}
 const c=current().puzzle.conclusion;
 openModal("Το συμπέρασμα του κεφαλαίου",'<p>'+esc(c.question)+'</p><div class="choices">'+c.options.map((o,i)=>button(o,"conclude:"+i)).join("")+'</div>'+
 (wrong?puzzleFeedback("Ξαναδιάβασε τα στοιχεία. Ποιο συμπέρασμα δικαιολογούν χωρίς να προσθέτεις κάτι που δεν γνωρίζεις;",false):""),"conclusion");
}
function showSelection(wrong=false){
 const p=current().puzzle;if(!["compare","order"].includes(p.type)||!ready())return;
 if(state.matched){showConclusion();return;}
 const isOrder=p.type==="order",selections=state.selection;
 const options=p.options.map((o,i)=>{
  const index=selections.indexOf(i),selected=index!==-1;
  return '<button type="button" class="pick'+(selected?' picked':'')+'" data-action="pick:'+i+'" aria-pressed="'+selected+'"'+(!selected&&selections.length>=p.answer.length?' disabled':'')+'><span class="pick-number">'+(selected?(isOrder?index+1:"✓"):"·")+'</span><span>'+esc(o)+(p.routeAssets?'<br><img class="route-thumbnail" src="'+ASSETS[p.routeAssets[i]]+'" alt="">':'')+'</span></button>';
 }).join("");
 const selectedText=isOrder?'<div class="sequence"><h3>Η σειρά σου</h3>'+(selections.length?selections.map((i,n)=>'<p><strong>'+(n+1)+'.</strong> '+esc(p.options[i])+'</p>').join(""):'<p class="empty">Επίλεξε το πρώτο γεγονός.</p>')+'</div>':'<p class="puzzle-progress">Επιλεγμένα: '+selections.length+'/'+p.answer.length+'</p>';
 openModal(p.title,'<p>'+esc(p.intro)+'</p>'+selectedText+'<div class="choices">'+options+'</div>'+
 (wrong?puzzleFeedback("Όχι ακόμα. "+puzzleHints(p.type)[1],false):"")+actionRow(button("Καθαρισμός επιλογών","clear-picks","quiet",selections.length===0),button("Έλεγχος","check-picks","primary",selections.length!==p.answer.length)),"selection");
}
function pick(i){
 const p=current().puzzle;if(modalMode!=="selection"||!ready()||state.matched||i<0||i>=p.options.length||!Number.isInteger(i))return;
 const ix=state.selection.indexOf(i);
 if(ix>=0)state.selection.splice(ix,1);else if(state.selection.length<p.answer.length)state.selection.push(i);
 save();showSelection();
}
function clearPicks(){if(modalMode!=="selection")return;state.selection=[];save();showSelection();}
function checkPicks(){
 const p=current().puzzle;if(modalMode!=="selection"||state.selection.length!==p.answer.length)return;
 const correct=p.type==="order"?p.answer.every((v,i)=>state.selection[i]===v):p.answer.every(v=>state.selection.includes(v));
 if(!correct){showSelection(true);return;}
 state.matched=true;save();openModal(p.title,puzzleFeedback(p.success,true)+actionRow(button("Συνέχεια","puzzle","primary")),"puzzle-feedback");
}
function conclude(i){
 const c=current().puzzle.conclusion;
 if(modalMode!=="conclusion"||!ready()||!mainSolved())return;
 if(i!==c.answer){showConclusion(true);return;}
 state.conclusion=true;save();render();showComplete();
}
function showPuzzle(){
 if(!ready())return;if(state.conclusion){showComplete();return;}
 const p=current().puzzle;
 if(p.type==="classify")showClassify();else if(p.type==="match")showMatch();else showSelection();
}
function showComplete(){
 if(!state.conclusion)return;
 if(lastChapter()){if(state.done)showEnding();else showDecision();return;}
 openModal("Το κεφάλαιο ολοκληρώθηκε",'<p class="kicker">ΚΕΦΑΛΑΙΟ '+roman[state.chapter]+' · '+esc(current().title)+'</p><p>'+esc(current().recap)+'</p><div class="source-card"><h3>Επόμενο κεφάλαιο</h3><p>'+esc(CHAPTERS[state.chapter+1].title)+'</p></div>'+actionRow(button("Δες το ημερολόγιο","journal"),button("Συνέχεια στο επόμενο κεφάλαιο","next","primary")),"complete");
}
function nextChapter(){
 if(!state.conclusion||lastChapter())return;
 state.chapter++;state.location=current().start;state.correct=[];state.matched=false;state.selection=[];state.conclusion=false;state.done=false;state.ending=null;activeDialogue=null;
 $("hint-box").hidden=true;$("hint").setAttribute("aria-expanded","false");render();save();
 window.scrollTo?.(0,0);
 openModal("Κεφάλαιο "+roman[state.chapter]+" · "+current().title,'<p>'+esc(CHAPTERS[state.chapter-1].recap)+'</p><div class="clue-callout"><strong>Η νέα αποστολή</strong><p>'+esc(current().goal)+'</p></div>'+actionRow(button("Ξεκίνα την έρευνα","close","primary")),"chapter-intro");
}
function showDecision(){
 if(!lastChapter()||!state.conclusion)return;
 openModal("Η τελική απόφαση",'<p>'+esc(current().recap)+'</p><p>Πώς θα χρησιμοποιήσεις όσα έμαθες; Η επιλογή σου καθορίζει την κατάληξη.</p><div class="choices">'+ENDINGS.map(e=>button(e.choice,"ending:"+e.id)).join("")+'</div>',"decision");
}
function chooseEnding(id){
 if(modalMode!=="decision"||!lastChapter()||!state.conclusion||!ENDINGS.some(e=>e.id===id))return;
 state.done=true;state.ending=id;render();save();showEnding();
}
function showEnding(){
 const e=ENDINGS.find(x=>x.id===state.ending);if(!state.done||!e)return;
 openModal(e.title,'<p class="kicker">Η ΚΑΤΑΛΗΞΗ ΣΟΥ</p><p>'+esc(e.body)+'</p><div class="clue-callout"><strong>Τι μας δείχνει η επιλογή;</strong><p>'+esc(e.lesson)+'</p></div><div class="source-card"><h3>Ιστορία και μυθοπλασία</h3><p>'+esc(HISTORICAL_CLOSING)+'</p></div>'+actionRow(button("Δοκίμασε άλλη κατάληξη","rethink"),button("Ημερολόγιο","journal"),button("Αρχική οθόνη","home","primary")),"ending");
}
function showMenu(){openModal("Μενού",'<p>Η πρόοδός σου παραμένει στη συσκευή, εφόσον επιτρέπεται η τοπική αποθήκευση.</p>'+actionRow(button("Συνέχεια παιχνιδιού","close","primary"),button("Ιστορικός πρόλογος","history"),button("Λεξιλόγιο","glossary"),button("Αρχική οθόνη","home")),"menu");}
function handleAction(value){
 const [action,a,b]=value.split(":");
 if(action==="close")closeModal();
 else if(action==="history-start")history(true);
 else if(action==="history")history(false);
 else if(action==="brief")showBrief();
 else if(action==="begin"){resetGame();openGuide("start");}
 else if(action==="home")home();
 else if(action==="journal")showJournal();
 else if(action==="dialogue")dialogueChoice(a,Number(b));
 else if(action==="repair"&&modalMode==="dialogue"&&state.trust[a]===-1)dialogueChoice(a,1);
 else if(action==="puzzle")showPuzzle();
 else if(action==="classify")classify(Number(a),Number(b));
 else if(action==="match")match(Number(a));
 else if(action==="conclude")conclude(Number(a));
 else if(action==="pick")pick(Number(a));
 else if(action==="clear-picks")clearPicks();
 else if(action==="check-picks")checkPicks();
 else if(action==="next")nextChapter();
 else if(action==="ending")chooseEnding(a);
 else if(action==="rethink")showDecision();
 else if(action==="glossary")showGlossary();
}
function delegate(id,key,fn){
 $(id).addEventListener("click",event=>{
  const el=event.target.closest("[data-"+key+"]");if(el&&!el.disabled)fn(el.dataset[key]);
 });
}
delegate("hotspots","spot",inspect);delegate("spot-list","spot",inspect);
delegate("locations","loc",go);delegate("items","clue",detail);delegate("modal-body","action",handleAction);
$("new").onclick=showNew;$("resume").onclick=resumeGame;$("history").onclick=()=>history(false);
$("journal").onclick=showJournal;$("menu").onclick=showMenu;$("hint").onclick=showHint;$("board").onclick=showPuzzle;
$("modal-close").onclick=closeModal;
$("glossary").onclick=showGlossary;
$("research-jump").onclick=()=>{$("research-panel").scrollIntoView?.({block:"start"});$("research-panel").focus?.({preventScroll:true});};
$("scene-jump").onclick=()=>{$("stage").scrollIntoView?.({block:"start"});$("stage").focus?.({preventScroll:true});};
$("modal").addEventListener("close",()=>{modalMode="";if(lastFocus?.isConnected&&!lastFocus.hidden)lastFocus.focus?.({preventScroll:true});else if(playing&&!$("game").hidden)$("stage").focus?.({preventScroll:true});});

(function screenControls(){
 const root=document.documentElement,buttons=[$("full-start"),$("full-screen")],notices=[$("full-start-status"),$("full-game-status")];
 const request=root.requestFullscreen||root.webkitRequestFullscreen,exit=document.exitFullscreen||document.webkitExitFullscreen;
 const available=typeof request==="function"&&typeof exit==="function"&&(document.fullscreenEnabled!==false||document.webkitFullscreenEnabled===true);
 const isFull=()=>!!(document.fullscreenElement||document.webkitFullscreenElement);
 function update(){for(const b of buttons){b.hidden=!available&&!isFull();b.textContent=isFull()?"Έξοδος πλήρους οθόνης":"Πλήρης οθόνη";b.setAttribute("aria-pressed",String(isFull()));}}
 function notice(t){for(const n of notices){n.textContent=t;n.hidden=!t;}}
 async function toggle(){try{notice("");if(isFull())await exit.call(document);else if(available)await request.call(root);update();}catch(_){notice("Η πλήρης οθόνη δεν υποστηρίζεται εδώ.");update();}}
 buttons.forEach(b=>b.onclick=toggle);
 document.addEventListener("fullscreenchange",update);document.addEventListener("webkitfullscreenchange",update);update();
})();
$("landing-image").src=ASSETS[GAME.scenes[0].asset];
syncResume();
