const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const ctx = {db:{items:[{id:'a',title:'Study',date:'2026-12-22',type:'task'}],categories:[],calendarLinks:{}},save(){},confirm(){throw Error('Unexpected prompt')},crypto:require('node:crypto').webcrypto,TextEncoder,$(){return null},render(){},dateOffset(d,n){const x=new Date(d+'T00:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)},console};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('gcal.js','utf8'),ctx);
async function run(){
    vm.runInContext("calendarToken='test';calendarAccount='u';calendarExpiry=Date.now()+60000;db.calendarLinks.u={orphan:{id:'old',etag:'x',signature:'old'}}",ctx);
    let calls=[];
    ctx.fetch=async(url,opt)=>{calls.push(opt);const body=JSON.parse(opt.body||'{}');return {ok:true,status:200,json:async()=>({...body,id:body.id||url.split('/').pop(),etag:'e1'})}};
    await vm.runInContext('syncCalendar(true)',ctx);
    assert.equal(calls.length,1);assert.equal(calls[0].method,'POST');assert.ok(ctx.db.calendarLinks.u.orphan);assert.ok(ctx.db.calendarLinks.u.a);
    ctx.db.items[0].title='Changed';calls=[];
    await vm.runInContext('syncCalendar(true)',ctx);
    assert.equal(calls.length,1);assert.equal(calls[0].method,'PATCH');assert.equal(calls[0].headers['If-Match'],'e1');assert.ok(ctx.db.calendarLinks.u.orphan);
    calls=[];ctx.db.items[0].title='Again';ctx.fetch=async(url,opt)=>{calls.push(opt);return {ok:false,status:412}};
    await assert.rejects(vm.runInContext('syncCalendar(true)',ctx),/412/);assert.deepEqual(calls.map(x=>x.method),['PATCH']);
    delete ctx.db.calendarLinks.u.a;calls=[];ctx.fetch=async(url,opt)=>{calls.push(opt);if(opt.method==='POST')return {ok:false,status:409};return {ok:true,status:200,json:async()=>({id:url.split('/').pop(),etag:'e2',summary:'Again',description:'',colorId:'1',start:{date:'2026-12-23'},end:{date:'2026-12-24'}})}};
    await assert.rejects(vm.runInContext('syncCalendar(true)',ctx),/Export ID conflict/);assert.deepEqual(calls.map(x=>x.method),['POST','GET']);assert.equal(ctx.db.calendarLinks.u.a,undefined);
    ctx.fetch=async()=>({ok:false,status:401});await assert.rejects(vm.runInContext('calendarRequest()',ctx),/expired/);assert.equal(vm.runInContext('calendarToken',ctx),null);
    ctx.fetch=async()=>({ok:true,json:async()=>({sub:'wrong'})});await assert.rejects(vm.runInContext("useLoginCalendarToken('t',{identities:[{provider:'google',identity_data:{sub:'right'}}]})",ctx),/do not match/);assert.equal(vm.runInContext('calendarToken',ctx),null);
    console.log('Mock Calendar create, update, no-delete and conflict tests passed');
}
run().catch(e=>{console.error(e);process.exitCode=1});
