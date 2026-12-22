// Pure helpers shared by browser sync and Node tests. No Firebase or network dependency.
export const MODULES = Object.freeze(['tasks','shopping','orders','money','bills','goals','prices','pantry','meals','dog','home','calendar','dates','decisions','docs']);
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const obj=x=>x!==null && typeof x==='object' && !Array.isArray(x);
export const validRevision=r=>Number.isSafeInteger(r)&&r>=0&&r<Number.MAX_SAFE_INTEGER;
export function assertState(s,{complete=false}={}){
 if(!obj(s)||!Array.isArray(s.names)||s.names.length!==2||!s.names.every(n=>typeof n==='string')||!obj(s.items))throw Error('מבנה נתונים לא תקין');
 const keys=['names','budget','share','dogName','rent','items','history'];
 if(Object.keys(s).some(k=>!keys.includes(k)&&!(k==='who'&&!complete))||complete&&keys.some(k=>!own(s,k)))throw Error('שדות נתונים לא מוכרים או חסרים');
 for(const k of ['budget','share','rent'])if(own(s,k)&&(!Number.isFinite(s[k])||s[k]<0||(k==='share'&&s[k]>100)||(k!=='share'&&s[k]>=1e15)))throw Error('ערך כספי לא תקין');
 if(own(s,'dogName')&&typeof s.dogName!=='string')throw Error('שם כלב לא תקין');
 if(own(s,'history')&&(!Array.isArray(s.history)||s.history.length>200||s.history.some(x=>!obj(x)||(own(x,'date')&&typeof x.date!=='string'))))throw Error('היסטוריה לא תקינה');
 if(Object.keys(s.items).some(k=>!MODULES.includes(k)))throw Error('מודול לא מוכר; נדרש עדכון אפליקציה');
 for(const k of MODULES){if(!own(s.items,k)){if(complete)throw Error('מודול חסר');continue;}const a=s.items[k];if(!Array.isArray(a))throw Error('רשימה לא תקינה');const ids=new Set();for(const x of a){if(!obj(x)||typeof x.id!=='string'||!/^[-\w]+$/.test(x.id)||ids.has(x.id))throw Error('מזהה פריט לא תקין או כפול; נדרש גיבוי ובדיקה');if(typeof x.title!=='string')throw Error('כותרת פריט לא תקינה');if(['date','unit','ingredients'].some(f=>own(x,f)&&typeof x[f]!=='string'))throw Error('תאריך פריט לא תקין');ids.add(x.id);}}
 return s;
}
export function payload(state){const p=JSON.parse(JSON.stringify(state));delete p.who;return assertState(p,{complete:true});}
export function readDocument(data){if(!obj(data)||!validRevision(data.revision))throw Error('גרסת נתונים לא תקינה');assertState(data.state);return {revision:data.revision,state:data.state};}
export class SyncConflict extends Error {constructor(){super('הנתונים השתנו במכשיר אחר. השינוי שלך לא נשמר.');this.name='SyncConflict';}}
// Compare-and-swap: never rebase an entire document to an unseen revision.
export function nextWrite(expected,remote,desired){const current=readDocument(remote);if(!validRevision(expected)||current.revision!==expected||!validRevision(expected+1))throw new SyncConflict();return {state:payload(desired),revision:expected+1};}
export function canApplySnapshot({pending,editing,currentRevision,incomingRevision}){return !pending&&!editing&&validRevision(incomingRevision)&&incomingRevision>=currentRevision;}
