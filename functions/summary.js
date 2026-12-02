'use strict';
function summarize(state, now=new Date()) {
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit',day:'2-digit'}).format(now), month=day.slice(0,7);
 const items=state.items||{}, rows=k=>Array.isArray(items[k])?items[k]:[], total=(a)=>a.reduce((n,x)=>n+(Number.isFinite(Number(x.amount))?Number(x.amount):0),0);
 const expenses=rows('money').filter(x=>x.kind==='הוצאה'&&String(x.date||'').startsWith(month));
 const income=rows('money').filter(x=>x.kind==='הכנסה'&&String(x.date||'').startsWith(month));
 const budget=Math.max(0,Number(state.budget)||0), spent=total(expenses), dateNum=Number(day.slice(-2)), days=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).getUTCDate();
 const upcoming=new Date(now.getTime()+7*86400000); const end=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jerusalem',year:'numeric',month:'2-digit',day:'2-digit'}).format(upcoming);
 const due=k=>rows(k).filter(x=>!x.done&&x.date&&x.date<=end).map(x=>({title:String(x.title||'').slice(0,180),date:String(x.date),overdue:x.date<day})).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,30);
 return {day,month,spent,income:total(income),budget,remaining:budget-spent,forecast:Math.round(spent/dateNum*days*100)/100, tasks:due('tasks'),bills:due('bills'),dog:due('dog'),openOrders:rows('orders').filter(x=>!['התקבל','בוטל'].includes(x.status)).length,generatedAt:now.toISOString()};
}
module.exports={summarize};
