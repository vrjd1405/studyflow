let reportDays=7;
function scopedTasks(days){
  const end=localToday(),start=dateOffset(end,1-days);
  return tasks().filter(x=>x.date>=start&&x.date<=end);
}
function summarize(list){
  const done=list.filter(x=>x.done);
  const minutes=a=>a.reduce((n,x)=>n+(Number(x.duration)||0),0);
  return {count:list.length,done:done.length,percent:pct(done.length,list.length),planned:minutes(list),completed:minutes(done)};
}
function dashboardInsights(){
 if(db.dashboardStats===false)return dashboardAlerts();
  if(!db.dailyStats?.[localToday()]){recordDailySnapshot();save()}
  return dashboardAlerts()+'<section class="card"><div class="sectionhead"><h2>Study progress</h2><button class="link" onclick="go(\'analytics\')">Explore analytics ›</button></div><div class="sf-metrics">'+[[1,'Today'],[7,'Last 7 days'],[30,'Last 30 days']].map(([days,label])=>{
    const s=summarize(scopedTasks(days));
    return `<button class="sf-metric" onclick="reportDays=${days};go('analytics')"><span>${label}</span><strong>${s.count?s.percent+'%':'—'}</strong><small>${s.done} / ${s.count} scheduled tasks</small><progress max="100" value="${s.percent}"></progress></button>`;
  }).join('')+'</div></section>';
}
function reportPanel(){
  const list=scopedTasks(reportDays),s=summarize(list),start=dateOffset(localToday(),1-reportDays);
  const sessions=(db.focusHistory||[]).filter(x=>x.date>=start&&x.date<=localToday());
  const rows=(field,keys,label)=>keys.map(k=>{
    const a=list.filter(x=>x[field]===k),m=summarize(a);
    return `<tr><th>${esc(label(k))}</th><td>${m.done}/${m.count}</td><td>${m.planned} min</td><td>${a.reduce((n,x)=>n+(x.moves?.length||0),0)}</td></tr>`;
  }).join('');
  return `<section class="card"><div class="sectionhead"><h2>Scheduled workload</h2><button class="link" onclick="downloadReport()">Export CSV</button></div><label>Period ending today <select class="field" onchange="reportDays=Number(this.value);render()">${[1,7,30,90].map(n=>`<option value="${n}" ${n===reportDays?'selected':''}>${n} days</option>`).join('')}</select></label><div class="sf-metrics"><div class="sf-metric">Planned<strong>${s.planned} min</strong></div><div class="sf-metric">Completed task estimates<strong>${s.completed} min</strong></div><div class="sf-metric">Finished focus sessions<strong>${sessions.reduce((n,x)=>n+Number(x.minutes||0),0)} min</strong></div></div><table><thead><tr><th>Subject / priority</th><th>Done</th><th>Planned</th><th>Moves</th></tr></thead><tbody>${rows('categoryId',db.categories.filter(c=>list.some(x=>x.categoryId===c.id)).map(c=>c.id),k=>cat(k).name)}${rows('priority',['High','Medium','Low'],k=>k)}</tbody></table></section>`;
}
function downloadReport(){
  const safe=v=>'"'+String(v??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"';
  const rows=scopedTasks(reportDays).map(x=>[x.title,cat(x.categoryId).name,x.date,x.priority,x.done,x.duration,x.completedAt]);
  const href=URL.createObjectURL(new Blob([['Title,Subject,Date,Priority,Done,Planned minutes,Completion timestamp',...rows.map(r=>r.map(safe).join(','))].join('\r\n')],{type:'text/csv'}));
  const link=document.createElement('a');link.href=href;link.download='studyflow-report.csv';link.click();setTimeout(()=>URL.revokeObjectURL(href),2000);
}
function recordDailySnapshot(){
  db.dailyStats??={};
  db.dailyStats[localToday()]={overdue:tasks().filter(x=>!x.done&&x.date&&x.date<localToday()).length};
}
function trendPanel(){
 const today=localToday(),start=dateOffset(today,1-reportDays);
 const dates=Object.keys(db.dailyStats||{}).filter(d=>d>=start&&d<=today).sort();
 const known=tasks().filter(x=>x.completedAt).map(x=>new Date(x.completedAt).toLocaleDateString('en-CA'));
 const sessions=(db.focusHistory||[]).filter(s=>s.date>=start&&s.date<=today);
 const active=new Set(sessions.map(s=>s.date));
 const postponed=new Map();
 for(const x of tasks())for(const m of x.moves||[]){
  const day=new Date(m.at).toLocaleDateString('en-CA');
  if(day>=start&&day<=today&&m.from&&m.to>m.from)postponed.set(x.categoryId,(postponed.get(x.categoryId)||0)+1);
 }
 const most=[...postponed].sort((a,b)=>b[1]-a[1])[0];
 return `<section class="card"><h2>Study consistency</h2><p>${active.size} days with a finished focus session · ${known.filter(d=>d>=start&&d<=today).length} currently completed tasks with a recorded finish in this period</p><p>Most postponed subject · ${most?esc(cat(most[0]).name)+' ('+most[1]+')':'No recorded postponements'}</p><details><summary>Daily overdue counts · ${dates.length} observed days</summary>${dates.map(d=>`<p>${esc(d)} <meter min="0" max="${Math.max(1,...dates.map(k=>db.dailyStats[k].overdue))}" value="${db.dailyStats[d].overdue}"></meter> ${db.dailyStats[d].overdue}</p>`).join('')||'Open the dashboard to record today’s count.'}</details></section>`;
}
document.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey||state.modal||state.screen==='intro'||e.target.closest?.('input,select,textarea,[contenteditable]'))return;
 if(e.key==='/'){e.preventDefault();openSearch()}else if(e.key==='n'){e.preventDefault();openItem()}
});
let audioContext;
function timerSound(preview=false){
 try{
 audioContext??=new AudioContext();if(preview)audioContext.resume().catch(()=>{});
 const tone=audioContext.createOscillator(),volume=audioContext.createGain();
 volume.gain.value=.04;tone.frequency.value=660;tone.connect(volume);volume.connect(audioContext.destination);tone.start();tone.stop(audioContext.currentTime+.18);
 }catch{}
}
function validateBackup(d){
 if(!d||!Array.isArray(d.categories)||!Array.isArray(d.items)||('notes'in d&&!Array.isArray(d.notes)))throw Error('Invalid backup');
 for(const rows of [d.items,d.categories,d.notes||[]]){
  if(rows.some(x=>!x||typeof x.id!=='string'||!x.id)||new Set(rows.map(x=>x.id)).size!==rows.length)throw Error('Invalid or duplicate records');
 }
 if(d.items.some(x=>typeof x.title!=='string'||!['task','event'].includes(x.type)||(x.date&&!/^\d{4}-\d\d-\d\d$/.test(x.date))))throw Error('Invalid activity');
}
function dashboardAlerts(){
 const pending=tasks().filter(x=>!x.done&&x.date),today=localToday();
 const late=pending.filter(x=>x.date<today);
 const next=pending.filter(x=>x.date>=today).sort((a,b)=>a.date.localeCompare(b.date))[0];
 return `<div class="sf-alerts"><button onclick="go('taskcenter');sfFilter('section','Overdue')"><strong>${late.length} overdue</strong><small>Review unfinished tasks ›</small></button>${next?`<button data-id="${esc(next.id)}" onclick="openItem(this.dataset.id)"><strong>${esc(next.title)}</strong><small>Next scheduled task · ${fmtDate(next.date)}</small></button>`:''}</div>`;
}
