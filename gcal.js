let calendarToken, calendarAccount, calendarExpiry=0, calendarMessage='Disconnected', calendarBusy=false, importList=[];
const calendarEndpoint='https://www.googleapis.com/calendar/v3/calendars/primary/events';
function calendarPanel(){
 return `<section class="card"><h2>Google Calendar</h2><p role="status" id="calendar-status">${esc(calendarMessage)}</p>${!cloudConfig.googleClientId?'Configure a Google OAuth web client to connect.':calendarToken?`<div class="sf-controls"><button class="primary" onclick="calendarRun(syncCalendar)">Sync exports</button><button class="secondary" onclick="calendarRun(listImports)">Choose events to import</button><button class="secondary" onclick="calendarRun(reviewLinkedEvents)">Review imported updates</button><button class="secondary" onclick="calendarRun(deleteOldCalendarExports)">Delete old exports</button><button class="secondary" onclick="calendarDisconnect()">Disconnect</button></div><label><input type="checkbox" ${db.calendarTasksOnly?'checked':''} onchange="db.calendarTasksOnly=this.checked;save()"> Export tasks only</label><div id="calendar-import"></div>`:'<button class="primary" onclick="calendarRun(connectCalendar)">Connect Calendar</button>'}</section>`;
}
function calendarStatus(s){calendarMessage=s;const n=$('#calendar-status');if(n)n.textContent=s}
async function calendarRun(fn){if(calendarBusy)return;if(typeof cloudBusy!=='undefined'&&cloudBusy)return calendarStatus('Device sync in progress. Try again.');calendarBusy=true;try{await fn()}catch(e){calendarStatus(e.message)}finally{calendarBusy=false}}
function calendarDisconnect(){calendarToken=null;calendarAccount=null;importList=[];calendarStatus('Disconnected');render()}
async function connectCalendar(){
 if(!window.google?.accounts?.oauth2){
   await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.onload=resolve;s.onerror=()=>reject(Error('Google sign-in unavailable'));document.head.append(s)});
 }
 const token=await new Promise((resolve,reject)=>google.accounts.oauth2.initTokenClient({client_id:cloudConfig.googleClientId,scope:'openid email https://www.googleapis.com/auth/calendar.events.owned',callback:r=>r.error?reject(Error(r.error)):resolve(r),error_callback:e=>reject(Error(e.type))}).requestAccessToken());
 const identity=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+token.access_token}});if(!identity.ok)throw Error('Could not verify Google account');
 const user=await identity.json();if(!user.sub)throw Error('Missing account identity');
 calendarToken=token.access_token;calendarExpiry=Date.now()+token.expires_in*1000;calendarAccount=user.sub;calendarStatus('Connected · '+user.email);render();
}
async function calendarRequest(path='',method='GET',body,etag){
 if(!calendarToken||Date.now()>=calendarExpiry){calendarDisconnect();throw Error('Session expired. Reconnect Calendar.')}
 const r=await fetch(calendarEndpoint+path,{method,headers:{Authorization:'Bearer '+calendarToken,'Content-Type':'application/json',...(etag?{'If-Match':etag}:{})},body:body?JSON.stringify(body):undefined});
if(r.status===401){calendarDisconnect();if(typeof toast==='function')toast('Calendar session expired. Reconnect in Profile.');throw Error('Calendar session expired. Reconnect in Profile.')}
 if(!r.ok){const error=Error('Google Calendar '+r.status+(r.status===412?' · event edited remotely. Review it before retrying.':''));error.status=r.status;throw error}
 return r.status===204?null:r.json();
}
function eventBody(x){
 const start=x.time?new Date(x.date+'T'+x.time):null;
 return {summary:x.title,description:x.notes||'',colorId:String(1+Math.max(0,db.categories.findIndex(c=>c.id===x.categoryId))%11),start:start?{dateTime:start.toISOString()}:{date:x.date},end:start?{dateTime:new Date(+start+(Number(x.duration)||30)*60000).toISOString()}:{date:dateOffset(x.date,1)}};
}
function calendarLinks(){db.calendarLinks??={};return db.calendarLinks[calendarAccount]??={}}
function sameCalendarEvent(e,b){return e.status!=='cancelled'&&e.summary===b.summary&&(e.description||'')===(b.description||'')&&String(e.colorId||'')===String(b.colorId||'')&&['start','end'].every(k=>b[k].date?e[k]?.date===b[k].date:!!e[k]?.dateTime&&Date.parse(e[k].dateTime)===Date.parse(b[k].dateTime))}
async function syncCalendar(auto=false){
 const links=calendarLinks(),list=db.items.filter(x=>x.date&&!x.googleSource&&(!db.calendarTasksOnly||x.type==='task'));
 const deleted=Object.keys(links).filter(id=>!db.items.some(x=>x.id===id));
 if(!auto&&!confirm('Review export: '+list.length+' eligible activities. No events will be deleted. Continue?'))return;
 let count=0;
 for(const x of list){
  const body=eventBody(x),signature=JSON.stringify(body),old=links[x.id];if(old?.signature===signature)continue;
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('studyflow:'+x.id));
  const id=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
  let event;
  if(old)event=await calendarRequest('/'+old.id,'PATCH',body,old.etag);
  else{
   try{event=await calendarRequest('','POST',{...body,id})}
   catch(e){if(e.status!==409)throw e;event=await calendarRequest('/'+id);if(!sameCalendarEvent(event,body))throw Error('Export ID conflict. Review Google Calendar.');}
  }
  links[x.id]={id:event.id,etag:event.etag,signature};save();count++;
 }
 // Orphaned exports are retained until explicitly removed.
 calendarStatus('Export finished · '+count+' changes');
}
async function listImports(){
 const params=new URLSearchParams({timeMin:new Date().toISOString(),timeMax:new Date(Date.now()+30*86400000).toISOString(),singleEvents:'true',orderBy:'startTime',maxResults:'250'});
 importList=[];const owned=new Set(Object.values(calendarLinks()).map(l=>l.id));
 do{const page=await calendarRequest('?'+params);importList.push(...(page.items||[]).filter(e=>!owned.has(e.id)));if(!page.nextPageToken)break;params.set('pageToken',page.nextPageToken)}while(true);
 const panel=$('#calendar-import');if(!panel)return;
 panel.innerHTML='<h3>Next 30 days</h3>'+importList.map((e,i)=>`<label style="display:block"><input type="checkbox" value="${i}"> ${esc(e.summary||'Busy')} · ${esc(e.start.date||new Date(e.start.dateTime).toLocaleString())}</label>`).join('')+(importList.length?'<button class="secondary" onclick="applyImports()">Import selected</button>':'No events in this period.');
}
function applyImports(){
 const ids=[...document.querySelectorAll('#calendar-import input:checked')].map(n=>Number(n.value));
 if(!ids.length)return calendarStatus('Choose events first');
 for(const i of ids)upsertCalendarEvent(importList[i]);
 save();calendarStatus('Imported '+ids.length+' events');render();
}
let importReview=[];
async function reviewLinkedEvents(){
 importReview=[];
 const items=db.items.filter(x=>x.googleSource?.startsWith(calendarAccount+'/'));
 for(const item of items){
  let event;
  try{event=await calendarRequest('/'+encodeURIComponent(item.googleSource.slice(calendarAccount.length+1)))}
  catch(e){if(![404,410].includes(e.status))throw e}
  if(!event||event.status==='cancelled')importReview.push({item,deleted:true});
  else if(event.etag!==item.googleEtag)importReview.push({item,event});
 }
 const panel=$('#calendar-import');if(!panel)return;
 panel.innerHTML='<h3>Review linked calendar changes</h3>'+importReview.map(({item,deleted,event},i)=>`<label style="display:block"><input type="checkbox" value="${i}"> ${esc(item.title)} · ${deleted?'Remove cancelled event':esc((event.summary||'Busy')+' · '+(event.start.dateTime||event.start.date))}</label>`).join('')+(importReview.length?'<button class="secondary" onclick="applyLinkedEvents()">Apply selected changes</button>':'Linked events are up to date.');
}
function applyLinkedEvents(){
 const selected=[...document.querySelectorAll('#calendar-import input:checked')].map(n=>importReview[Number(n.value)]);
 if(!selected.length)return calendarStatus('Choose changes first');
 localStorage.setItem(KEY+'-before-calendar',JSON.stringify(db));
 for(const {item,event,deleted} of selected){
  if(deleted)db.items=db.items.filter(x=>x.id!==item.id);
  else upsertCalendarEvent(event);
 }
 save();calendarStatus('Updated '+selected.length+' linked events');render();
}

function upsertCalendarEvent(e){
  const key=calendarAccount+'/'+e.id,start=e.start.dateTime&&new Date(e.start.dateTime);
  const date=start?[start.getFullYear(),String(start.getMonth()+1).padStart(2,'0'),String(start.getDate()).padStart(2,'0')].join('-'):e.start.date;
  const item={title:e.summary||'Busy',date,time:start?clockValue(start.getHours()*60+start.getMinutes()):'',duration:start?(Date.parse(e.end.dateTime)-start)/60000:(Date.parse(e.end.date)-Date.parse(date))/60000,googleSource:key,googleEtag:e.etag};
  const old=db.items.find(x=>x.googleSource===key);if(old){recordMove(old,item);Object.assign(old,item)}else db.items.push({...item,id:uid(),type:'event',categoryId:db.categories[0]?.id||'',done:false});
 }

 async function deleteOldCalendarExports(){
  const links=calendarLinks(), ids=Object.keys(links).filter(id=>!db.items.some(x=>x.id===id)), previews=[];
  if(!ids.length){calendarStatus('No old exports to delete.');return;}
  for(const id of ids){
   if(ids.length>10)ids.length=10;
   const link=links[id], event=await calendarRequest('/'+encodeURIComponent(link.id));
   if(!link.etag||event.etag!==link.etag||event.status==='cancelled')throw Error('An export changed in Calendar. Review it there before deleting.');
   previews.push({id,link,event});
  }
  if(!confirm('Delete these old StudyFlow exports from the primary calendar?\n\n'+previews.map(p=>(p.event.summary||'(untitled)')+' - '+(p.event.start?.dateTime||p.event.start?.date||'')).join('\n')))return;
  for(const {id,link} of previews){
   if(db.items.some(x=>x.id===id)||links[id]!==link)throw Error('Workspace changed. Review again.');
   await calendarRequest('/'+encodeURIComponent(link.id),'DELETE',undefined,link.etag);
   delete links[id];save();
  }
  calendarStatus('Deleted '+previews.length+' old exports.');
 }

function googleCloudSub(user){return user?.identities?.find(i=>i.provider==='google')?.identity_data?.sub||user?.user_metadata?.provider_id||null}
async function useLoginCalendarToken(token,user){const expected=googleCloudSub(user);if(!expected)throw Error('Cannot verify the Google account');const r=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+token}});if(!r.ok)throw Error('Google identity check failed');const info=await r.json();if(info.sub!==expected)throw Error('Calendar and device accounts do not match');calendarToken=token;calendarAccount=info.sub;calendarExpiry=Date.now()+45*60*1000;calendarStatus('Connected - '+(info.email||'Google account'))}
let autoCalendarTimer;function autoCalendarAfterCloud(){if(!calendarToken||!cloudUser||!googleCloudSub(cloudUser)||calendarAccount!==googleCloudSub(cloudUser)||document.hidden)return;if(Date.now()>=calendarExpiry){calendarToken=null;calendarAccount=null;calendarStatus('Calendar session expired. Reconnect in Profile.');if(typeof toast==='function')toast('Calendar session expired. Reconnect in Profile.');return}clearTimeout(autoCalendarTimer);autoCalendarTimer=setTimeout(()=>{if(calendarToken&&cloudUser&&!calendarBusy&&!document.hidden&&calendarAccount===googleCloudSub(cloudUser)&&Date.now()<calendarExpiry)calendarRun(()=>syncCalendar(true))},250)}
