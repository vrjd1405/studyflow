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
  return '<section class="card"><div class="sectionhead"><h2>Study progress</h2><button class="link" onclick="go(\'analytics\')">Explore analytics ›</button></div><div class="sf-metrics">'+[[1,'Today'],[7,'Last 7 days'],[30,'Last 30 days']].map(([days,label])=>{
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
