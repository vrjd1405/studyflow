const cloudConfig=window.studyflowConfig;
let conflictCopy;
let cloudClient,cloudUser,cloudBusy=false,cloudMessage='Local workspace',cloudTimer;
function cloudPanel(){
 const configured=cloudConfig.supabaseUrl&&cloudConfig.supabasePublishableKey;
 return `<section class="card"><h2>Device sync</h2><p id="cloud-status" role="status">${esc(cloudMessage)}</p>${conflictCopy&&cloudUser?'<button class="secondary" onclick="resolveCloudConflict()">Review conflicting copies</button>':''}${configured?(cloudUser?'<button class="secondary" onclick="cloudSync()">Sync now</button> <button class="secondary" onclick="disconnectCloud()">Disconnect</button>':'<button class="primary" onclick="connectCloud()">Connect Google account</button>'):'<p>Local mode. Configure the Supabase project to enable device sync.</p>'}</section>`;
}
function cloudStatus(msg){cloudMessage=msg;const el=$('#cloud-status');if(el)el.textContent=msg}
async function initCloud(){
 if(!cloudConfig.supabaseUrl||!cloudConfig.supabasePublishableKey)return;
 try{
 const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.8/+esm');
 cloudClient=createClient(cloudConfig.supabaseUrl,cloudConfig.supabasePublishableKey,{auth:{flowType:'pkce'}});
 const {data,error}=await cloudClient.auth.getSession();if(error)throw error;
 cloudUser=data.session?.user;
 if(cloudUser){
   const owner=localStorage.getItem(KEY+'-owner');
   if(owner&&owner!==cloudUser.id){await disconnectCloud();return cloudStatus('This device workspace belongs to another account.')}
   if(!owner&&!confirm('Link the local workspace to '+cloudUser.email+' and synchronize it?')){await disconnectCloud();return}
   localStorage.setItem(KEY+'-owner',cloudUser.id);await cloudSync();
 }
 if(state.screen==='profile'&&!state.modal)render();
 }catch(e){cloudStatus('Connection unavailable. Local changes retained. '+e.message)}
}
async function connectCloud(){if(!cloudClient)return cloudStatus('Connection unavailable. Reload when online.');const {error}=await cloudClient.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+location.pathname}});if(error)cloudStatus(error.message)}
async function disconnectCloud(){if(cloudClient)await cloudClient.auth.signOut({scope:'local'});cloudUser=null;cloudStatus('Disconnected. Local copy retained.');render()}
function queueCloud(){if(!cloudUser)return;clearTimeout(cloudTimer);cloudTimer=setTimeout(cloudSync,1200)}
const equalData=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function mergeData(base,local,remote,path='workspace'){
 if(equalData(local,remote)||equalData(remote,base))return local;
 if(equalData(local,base))return remote;
 if(['items','categories','notes'].includes(path)&&Array.isArray(local)&&Array.isArray(remote)){
   const byId=list=>Object.fromEntries((list||[]).map(x=>[x.id,x]));
   return Object.values(mergeData(byId(base),byId(local),byId(remote),path+' records'));
 }
 if(local&&remote&&typeof local==='object'&&typeof remote==='object'&&!Array.isArray(local)&&!Array.isArray(remote)){
   const result=Object.create(null);
   for(const k of new Set([...Object.keys(local),...Object.keys(remote)])){
     const v=mergeData(base?.[k],local[k],remote[k],k);if(v!==undefined)result[k]=v;
   }return result;
 }
 throw Object.assign(Error('Conflicting edits in '+path+'. Both copies are retained. Export your local backup before resolving.'),{conflict:true});
}
async function cloudSync(){
 if(cloudBusy||!cloudUser)return;
 if(!navigator.onLine)return cloudStatus('Offline · changes saved on device');
 cloudBusy=true;
 const userId=cloudUser.id, key=KEY+'-anchor-'+userId, table=cloudClient.from('studyflow_snapshots');
 try{
 const {data:remote,error}=await table.select('revision,payload').eq('user_id',userId).maybeSingle();if(error)throw error;
 if(remote)validateBackup(remote.payload);
 const base=JSON.parse(localStorage.getItem(key)||'null');
 const before=structuredClone(db);
 let merged;
 try{merged=remote?mergeData(base,before,remote.payload):before}catch(e){
  if(e.conflict){conflictCopy={remote,local:before,userId};if(state.screen==='profile')render()}throw e
 }
 conflictCopy=null;
 const rev=remote?remote.revision+1:1;
 if(!remote||!equalData(merged,remote.payload)){
   const req=remote?table.update({payload:merged,revision:rev}).eq('user_id',userId).eq('revision',remote.revision):table.insert({user_id:userId,payload:merged,revision:rev});
   const result=await req.select('revision').single();if(result.error)throw result.error;
 }
 if(cloudUser?.id!==userId)return;
 if(!equalData(before,db)){localStorage.setItem(key,JSON.stringify(before));queueCloud();return}
 localStorage.setItem(KEY,JSON.stringify(merged));localStorage.setItem(key,JSON.stringify(merged));db=merged;
 cloudStatus('Synced at '+new Date().toLocaleTimeString());if(!state.modal&&state.screen!=='intro'&&!equalData(before,merged))render();
 }catch(e){cloudStatus('Sync paused · '+e.message)}finally{cloudBusy=false}
}
window.addEventListener('online',queueCloud);
window.addEventListener('load',initCloud);
setInterval(()=>{if(cloudUser&&!document.hidden)cloudSync()},60000);
async function resolveCloudConflict(){
 const conflict=conflictCopy;if(!conflict||cloudUser?.id!==conflict.userId)return;
 const choice=prompt('Local copy: '+db.items.length+' activities. Cloud copy: '+conflict.remote.payload.items.length+' activities. Type LOCAL to keep this device’s copy, or CLOUD to use the saved cloud copy. Both originals will be backed up on this device.');
 if(!['LOCAL','CLOUD'].includes(choice))return;
 if(!equalData(db,conflict.local))return cloudSync();
 try{
 localStorage.setItem(KEY+'-conflict-backup',JSON.stringify({local:db,remote:conflict.remote.payload}));
 localStorage.setItem(KEY+'-anchor-'+cloudUser.id,JSON.stringify(conflict.remote.payload));
 if(choice==='CLOUD'){localStorage.setItem(KEY,JSON.stringify(conflict.remote.payload));db=conflict.remote.payload}
 conflictCopy=null;render();await cloudSync();
 }catch(e){cloudStatus('Recovery paused · '+e.message)}
}
