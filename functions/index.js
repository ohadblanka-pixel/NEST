'use strict';
const {initializeApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {onSchedule}=require('firebase-functions/v2/scheduler');
const {setGlobalOptions}=require('firebase-functions/v2');
const {summarize}=require('./summary');
const {household,members}=require('./household.json');
initializeApp();setGlobalOptions({region:'europe-west1',maxInstances:1,memory:'256MiB',timeoutSeconds:30});
const db=getFirestore(), source=db.collection('households').doc(household), target=db.collection('nestServer').doc(household);
function authorize(req){const t=req.auth?.token;if(!t||t.email_verified!==true||t.firebase?.sign_in_provider!=='google.com'||!members.includes(t.email))throw new HttpsError('permission-denied','Access denied');}
async function refresh(){const snap=await source.get();if(!snap.exists)throw new HttpsError('failed-precondition','Household not initialized');const summary=summarize(snap.data().state||{});await target.set({summary,sourceRevision:snap.data().revision});return summary;}
exports.nestStatus=onCall(async req=>{authorize(req);const snap=await target.get();return {connected:true,summary:snap.exists?snap.data().summary:null};});
exports.nestRefresh=onCall(async req=>{authorize(req);return {connected:true,summary:await refresh()};});
exports.nestDaily=onSchedule({schedule:'0 8 * * *',timeZone:'Asia/Jerusalem',retryCount:0},async()=>{await refresh();});
