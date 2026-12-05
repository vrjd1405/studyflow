const batchIds=new Set();
let pendingMoves=[], undoMoves=[];
function recordMove(item,next){
  if(item.date===next.date && (item.time||'')===(next.time||''))return;
  if(!Object.hasOwn(item,'originalDate'))item.originalDate=item.date||'';
  (item.moves??=[]).push({at:new Date().toISOString(),from:item.date||'',to:next.date||'',time:item.time||'',nextTime:next.time||''});
}
function moveDetails(x){
  const days=(Date.parse(localToday())-Date.parse(x.date))/86400000;
  const history=(x.moves||[]).map(m=>esc((m.from||'Unscheduled')+' '+m.time+' → '+(m.to||'Unscheduled')+' '+m.nextTime)).join('<br>');
  return (days>0?days+' days overdue · ':'')+(history?'<details><summary>Original '+esc(x.originalDate||'unscheduled')+' · History</summary>'+history+'</details>':'');
}
function selectBatch(box){if(box.checked)batchIds.add(box.dataset.id);else batchIds.delete(box.dataset.id);document.querySelector('#batch-count').textContent=batchIds.size}
function batchPanel(){return `<section class="card"><h2>Reschedule tasks</h2><p>Select tasks using the first checkbox in each row.</p><div class="sf-controls"><label>New date<input id="batch-date" class="field" type="date" value="${localToday()}"></label><label>Study from<input class="field" id="work-start" type="time" value="${esc(db.studyHours?.start||'09:00')}"></label><label>Until<input class="field" id="work-end" type="time" value="${esc(db.studyHours?.end||'20:00')}"></label><button class="secondary" onclick="batchPreview(false)">Preview move (<span id="batch-count">${batchIds.size}</span>)</button><button class="primary" onclick="batchPreview(true)">Find free slots</button>${undoMoves.length?'<button class="secondary" onclick="undoBatch()">Undo last move</button>':''}</div><div id="proposal" aria-live="polite"></div></section>`}
function batchPreview(auto){
  const start=$('#work-start').value,end=$('#work-end').value,date=$('#batch-date').value;
  if(!date||!start||!end||start>=end)return toast('Choose a date and valid study hours');
  db.studyHours={start,end};save();
  previewMoves(tasks().filter(x=>batchIds.has(x.id)&&!x.done),date,auto);
}
function bounds(x){const start=Date.parse(x.date+'T'+(x.time||'00:00'));return [start,start+(x.time?(Number(x.duration)||30):Math.max(1440,Number(x.duration)||0))*60000]}
function overlaps(a,b,gap=0){const [s,e]=bounds(a),[t,u]=bounds(b);return s<u+gap*60000&&t<e+gap*60000}
function previewMoves(items,date,auto){
  const panel=$('#proposal');pendingMoves=[];
  if(!items.length){panel.textContent='Select at least one unfinished task.';return}
  const busy=db.items.filter(x=>!items.includes(x)&&x.date&&(x.time||x.type==='event'));
  const rank={High:0,Medium:1,Low:2};
  for(const x of items.sort((a,b)=>(rank[a.priority]??1)-(rank[b.priority]??1))){
    const next={...x,date};
    if(auto){
      let found=false;
      for(let day=0;day<30&&!found;day++){
        next.date=dateOffset(date,day);
        for(let m=clockMinutes(db.studyHours.start);m+(Number(x.duration)||30)<=clockMinutes(db.studyHours.end);m+=5){
          next.time=clockValue(m);next.endTime=clockValue(m+(Number(x.duration)||30));
          if(bounds(next)[0]>=Date.now()&&!busy.some(b=>overlaps(b,next,10))){found=true;break}
        }
      }
      if(!found){pendingMoves=[];panel.textContent='No complete plan fits within 30 days. Adjust the hours or selection.';return}
    }
    const conflict=next.time&&busy.some(b=>overlaps(b,next));
    const duplicate=db.items.some(b=>b.id!==x.id&&b.title===x.title&&b.date===next.date&&b.time===next.time);
    pendingMoves.push({x,next,warning:[conflict?'Overlap':'',duplicate?'Possible duplicate':''].filter(Boolean).join(' · ')});busy.push(next);
  }
  panel.innerHTML='<h3>Review schedule</h3>'+pendingMoves.map(({x,next,warning})=>'<p>'+esc(x.title)+' · '+esc(next.date)+' '+esc(next.time||'Anytime')+' '+esc(warning)+'</p>').join('')+'<button class="primary" onclick="applyBatch()">Apply changes</button> <button class="secondary" onclick="pendingMoves=[];render()">Cancel</button>';
  panel.scrollIntoView({block:'nearest'});
}
function applyBatch(){
  undoMoves=[];
  for(const {x,next} of pendingMoves){
    if(!db.items.includes(x)||x.done)continue;
    const before={date:x.date,time:x.time,endTime:x.endTime};
    recordMove(x,next);Object.assign(x,{date:next.date,time:next.time,endTime:next.endTime});
    undoMoves.push({x,before,after:JSON.stringify(x)});
  }
  pendingMoves=[];batchIds.clear();save();render();
}
function undoBatch(){
  if(undoMoves.some(({x,after})=>!db.items.includes(x)||JSON.stringify(x)!==after))return toast('A moved task was edited. Review its history.');
  for(const {x,before} of undoMoves){recordMove(x,before);Object.assign(x,before)}
  undoMoves=[];save();render();
}
