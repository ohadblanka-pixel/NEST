import {config,household,members} from './firebase-config.js';
import {payload,readDocument,nextWrite,canApplySnapshot,SyncConflict} from './sync-core.mjs?v=4.0.2';
const N=window.Nest;
// No cloud data is displayed before a verified, server-confirmed session.
N.lock();
let auth=null, unsubscribe=null, generation=0, current=null, startupError='';
function panel(){
 const p=document.getElementById('cloudPanel');if(!p)return;p.replaceChildren();
 if(startupError){const msg=document.createElement('p');msg.textContent=startupError;p.append(msg);}
 if(!auth)return;
 const b=document.createElement('button');b.className='primary';b.textContent=auth.currentUser?'יציאה מהחשבון':'כניסה עם Google';
 b.onclick=async()=>{try{if(auth.currentUser){if(current?.pending||current?.failed){N.toast('יש לסיים או לשחזר את השמירה לפני יציאה');return;}await auth.signOut();}else await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider());}catch(e){N.toast(e.message);}};p.append(b);
}
window.addEventListener('nest-render',panel);
window.addEventListener('beforeunload',e=>{if(current?.pending||current?.failed||N.isEditing()){e.preventDefault();e.returnValue='';}});
function loadScript(name){return new Promise((resolve,reject)=>{const el=document.createElement('script');el.src=`https://www.gstatic.com/firebasejs/10.14.1/firebase-${name}-compat.js`;el.onload=resolve;el.onerror=()=>reject(Error('טעינת Firebase נכשלה'));document.head.append(el);});}
function startSession(user,db,ref,epoch,index){
 const ctx={epoch,index,revision:-1,latest:null,pending:false,failed:null,active:false};current=ctx;
 const alive=()=>current===ctx&&generation===epoch&&auth.currentUser?.uid===user.uid;
 const status=t=>{if(alive())document.getElementById('status').textContent=t;};
 const flush=()=>{
  if(!alive()||!ctx.latest||ctx.failed||!canApplySnapshot({pending:ctx.pending,editing:N.isEditing(),currentRevision:ctx.revision,incomingRevision:ctx.latest.revision}))return;
  if(ctx.active&&ctx.latest.revision===ctx.revision)return;
  ctx.revision=ctx.latest.revision;
  N.receive(ctx.latest.state,index);
  if(!ctx.active){ctx.active=true;N.activate(adapter,index);}status('ענן · מסונכרן');
 };
 const accept=data=>{const d=readDocument(data);if(!ctx.latest||d.revision>=ctx.latest.revision)ctx.latest=d;};
 const button=(parent,label,fn)=>{const b=document.createElement('button');b.textContent=label;b.onclick=fn;parent.append(b);};
 async function commit(draft,expected){
  if(!alive())return;
  ctx.pending=true;ctx.failed=null;status('שומר בענן…');N.render();
  try{
   const committed=await db.runTransaction(async tx=>{
    if(!alive())throw Error('החיבור השתנה');const snap=await tx.get(ref);if(!alive())throw Error('החיבור השתנה');
    if(!snap.exists)throw new SyncConflict();const update=nextWrite(expected,snap.data(),draft);
    tx.update(ref,{...update,updatedAt:firebase.firestore.FieldValue.serverTimestamp()});return update;
   });
   if(!alive())return;accept(committed);ctx.pending=false;flush();N.render();status('ענן · מסונכרן');
  }catch(e){if(!alive())return;ctx.pending=false;ctx.failed={draft,expected,message:e.message||'השמירה נכשלה',conflict:e instanceof SyncConflict||e?.name==='SyncConflict'};status('שינוי לא נשמר');N.render();}
 }
 const adapter={
  blocked:()=>ctx.pending||!!ctx.failed,
  write(state){if(!alive()||!ctx.active||ctx.pending||ctx.failed)return Promise.reject(Error('החיבור אינו מוכן לשמירה'));let draft;try{draft=payload(state);}catch(e){ctx.failed={draft:structuredClone(state),expected:ctx.revision,message:e.message,invalid:true};status('שינוי לא נשמר');N.render();return Promise.resolve();}return commit(draft,ctx.revision);},
  renderBlocked(){const host=document.getElementById('view');host.replaceChildren();const card=document.createElement('div');card.className='card';host.append(card);const h=document.createElement('h2');h.textContent=ctx.pending?'שומר בענן…':'השינוי עדיין לא נשמר';card.append(h);const p=document.createElement('p');p.textContent=ctx.pending?'יש להמתין לאישור השרת לפני שינוי נוסף.':ctx.failed?.message||'אירעה תקלה';card.append(p);if(ctx.pending)return;
   const failed=ctx.failed;const note=document.createElement('p');note.textContent='השינוי נשמר בזיכרון של הלשונית בלבד. אפשר להוריד עותק לשחזור לפני טעינת הנתונים האחרונים. אין לייבא את העותק בשלמותו מעל שינויים חדשים ללא בדיקה.';card.append(note);
   button(card,'הורדת עותק השינוי שלא נשמר',()=>{if(alive()&&ctx.failed===failed)N.downloadDraft(failed.draft);});
   if(!failed.conflict&&!failed.invalid)button(card,'נסה שוב',()=>{if(alive()&&ctx.failed===failed)void commit(failed.draft,failed.expected);});
   button(card,'טען את הנתונים האחרונים מהענן',async()=>{if(!alive()||ctx.failed!==failed||!confirm('לוותר על השינוי המקומי שלא נשמר? מומלץ להוריד עותק לפני כן.'))return;ctx.pending=true;N.render();try{const snap=await ref.get({source:'server'});if(!alive())return;if(!snap.exists)throw Error('מרחב הבית לא נמצא');accept(snap.data());ctx.failed=null;ctx.pending=false;ctx.revision=-1;flush();N.render();}catch(e){if(alive()){ctx.pending=false;failed.message=e.message;N.render();}}});
  },flush
 };
 return {ctx,alive,accept,flush};
}
// Snapshot application is deferred while a form is being edited or a write is in flight.
window.addEventListener('nest-render',()=>queueMicrotask(()=>current?.adapterFlush?.()));
document.getElementById('modal').addEventListener('close',()=>queueMicrotask(()=>current?.adapterFlush?.()));
try{
 if(!config)throw Error('הגדרת Firebase חסרה; המרחב נשאר נעול');
 for(const name of ['app','app-check','auth','firestore'])await loadScript(name);
 firebase.initializeApp(config);
 const appCheck=firebase.appCheck();
 appCheck.activate(new firebase.appCheck.ReCaptchaEnterpriseProvider('6LccoU4uAAAAAIWELJupRvTxDJ1K2QIkI1NG_9Zx'),true);
 auth=firebase.auth();const db=firebase.firestore();const ref=db.collection('households').doc(household);panel();
 auth.onAuthStateChanged(async user=>{
  const epoch=++generation;unsubscribe?.();unsubscribe=null;current=null;startupError='';N.lock();if(!user)return;
  const index=members.indexOf(user.email);
  if(index<0||!user.emailVerified){startupError='אין הרשאה לחשבון זה';panel();await auth.signOut();return;}
  try{
   const proof=await appCheck.getToken(false);if(epoch!==generation)return;if(!proof?.token)throw Error('אימות אבטחת האפליקציה נכשל');
   const token=await user.getIdTokenResult();if(epoch!==generation)return;if(token.signInProvider!=='google.com')throw Error('נדרשת כניסה מאומתת עם Google');
   const session=startSession(user,db,ref,epoch,index);session.ctx.adapterFlush=session.flush;
   let snap=await ref.get({source:'server'});if(!session.alive())return;
   if(!snap.exists){
    if(!confirm('לא נמצא מרחב זוגי בענן. ליצור מרחב חדש מהגיבוי המקומי במכשיר?')){await auth.signOut();return;}
    const initial=payload(N.getLocalState());await db.runTransaction(async tx=>{if(!session.alive())throw Error('החיבור השתנה');const check=await tx.get(ref);if(!session.alive())throw Error('החיבור השתנה');if(!check.exists)tx.set(ref,{state:initial,revision:0,updatedAt:firebase.firestore.FieldValue.serverTimestamp()});});
    if(!session.alive())return;snap=await ref.get({source:'server'});
   }
   if(!session.alive())return;if(!snap.exists)throw Error('מרחב הבית לא נמצא');session.accept(snap.data());session.flush();
   unsubscribe=ref.onSnapshot({includeMetadataChanges:true},s=>{if(!session.alive()||s.metadata.hasPendingWrites||s.metadata.fromCache)return;try{if(!s.exists)throw Error('מרחב הבית לא נמצא');session.accept(s.data());session.flush();}catch(e){sessionError(e);}},sessionError);
   function sessionError(e){if(!session.alive())return;startupError=e.message+(session.ctx.pending||session.ctx.failed?' · החיבור הופסק, ייתכן ששינוי שלא אושר לא נשמר.':'');unsubscribe?.();unsubscribe=null;current=null;N.lock();panel();}
  }catch(e){if(epoch===generation){startupError=e.message;current=null;N.lock();panel();}}
 });
}catch(e){startupError=e.message;N.lock();panel();}
