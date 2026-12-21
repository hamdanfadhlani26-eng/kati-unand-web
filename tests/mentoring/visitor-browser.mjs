import {db,ids,expertIds} from './expert-security.mjs';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
const cwd=fileURLToPath(new URL('../../',import.meta.url)),work=fs.mkdtempSync(path.join(os.tmpdir(),'alumnova-auth-test-'));
await db.exec('reset role');await db.exec(fs.readFileSync(new URL('../../supabase/migrations/20261217_mentor_auto_publication.sql',import.meta.url),'utf8'));
await db.exec(fs.readFileSync(new URL('../../supabase/migrations/20261219_professional_mentor_registration.sql',import.meta.url),'utf8'));
await db.exec(fs.readFileSync(new URL('../../supabase/migrations/20261220_pause_mentor_selection.sql',import.meta.url),'utf8'));
let mailRequests=0,guestRequests=0,guestEnabled=true,dashboardEnabled=true,expertEnabled=true,googleEnabled=true;
const fatalTimer=setTimeout(()=>{console.error('Browser test timeout');process.exit(1);},180000);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','3021'],{cwd,windowsHide:true,stdio:['ignore','pipe','pipe']});
let serverLog='';server.stdout.on('data',d=>serverLog+=d);server.stderr.on('data',d=>serverLog+=d);
const browser=spawn(process.env.CHROME_PATH || 'C:/Users/Asus/AppData/Local/Google/Chrome/Application/chrome.exe',['--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--remote-debugging-port=9232',`--user-data-dir=${path.join(work,'production-browser-profile-'+Date.now())}`,'about:blank'],{windowsHide:true,stdio:['ignore','pipe','pipe']});
let browserLog='';browser.stderr.on('data',d=>browserLog+=d);
let socket;const checks=[],errors=[];let dbQueue=Promise.resolve();
const guestEmails={};
const googleUsers=new Set();let oauthRole='',oauthLoginRole='',oauthFailure='',linkRequests=0,oauthLogins=0;
function userFor(role){const google=googleUsers.has(role),guest=role.startsWith('browser')&&!google;return {id:ids[role],email:guest?'':google?'google-owner@example.test':role+'@example.test',is_anonymous:guest,aud:'authenticated',role:'authenticated',email_confirmed_at:guest?null:'2026-01-01T00:00:00Z',created_at:'2026-01-01T00:00:00Z',app_metadata:{provider:guest?'anonymous':google?'google':'email',providers:google?['google']:[]},user_metadata:role.startsWith('browser')?{tracking_email:guestEmails[role]}:{},identities:google?[{id:'google-fixture',provider:'google',user_id:ids[role]}]:[]};}
function tokenFor(role){const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');return `${encode({alg:'HS256',typ:'JWT'})}.${encode({sub:ids[role],email:role+'@example.test',aud:'authenticated',role:'authenticated',iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600})}.test`;}
// Seed requests that predate the pause; new browser requests remain blocked by the real SQL.
async function legacyRequest(role,expert,goal,interest='Supply Chain & Logistics'){
 await dbQueue;await db.exec('reset role');
 return (await db.query("insert into mentoring_requests(expert_id,expert_name,mentor_id,participant_id,interest,goal,availability) select a.id::text,a.nama,l.mentor_id,$1,$2,$3,'Saturday' from alumni_profiles a left join mentoring_expert_links l on l.expert_id=a.id::text where a.id=$4 returning id",[ids[role],interest,goal,expert])).rows[0].id;
}
async function main(){
 for(let i=0;i<100;i++){try{await fetch('http://127.0.0.1:3021');break;}catch{await sleep(150);if(i===99)throw Error(serverLog);}}
 let targets;for(let i=0;i<80;i++){try{targets=await(await fetch('http://127.0.0.1:9232/json')).json();break;}catch{await sleep(150);}}
 if(!targets)throw Error(browserLog);
 socket=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>socket.addEventListener('open',r,{once:true}));
 let seq=0;const pending=new Map();
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});
 async function intercept(params){
  const req=params.request,url=new URL(req.url),payload=req.postData?JSON.parse(req.postData):{};
  let response={},status=200,redirect='';
  let role;
  try{const auth=req.headers.Authorization||req.headers.authorization;const jwt=JSON.parse(Buffer.from(auth.split(' ')[1].split('.')[1],'base64url'));role=Object.keys(ids).find(k=>ids[k]===jwt.sub);}catch{}
  try{
   if(req.method==='OPTIONS')response={};
   else if(url.pathname==='/auth/v1/settings')response={external:{google:googleEnabled}};
   else if(['/auth/v1/otp','/auth/v1/verify','/auth/v1/recover','/auth/v1/resend'].includes(url.pathname)) {mailRequests++;throw Error('Email authentication must not be used');}
   else if(url.pathname==='/auth/v1/signup') {
     assert.equal(payload.email,undefined);assert.equal(payload.password,undefined);
     if(!guestEnabled){status=422;response={code:'anonymous_provider_disabled',msg:'Anonymous sign-ins are disabled'};}
     else {
       guestRequests++;role='browser'+guestRequests;ids[role]='00000000-0000-4000-8000-'+String(100+guestRequests).padStart(12,'0');guestEmails[role]=payload.data?.tracking_email;
       await db.exec('reset role');await db.query('insert into auth.users(id,is_anonymous) values($1,true)',[ids[role]]);
       response={access_token:tokenFor(role),refresh_token:'refresh-'+role,token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,user:userFor(role)};
     }
   }
   else if(url.pathname==='/auth/v1/user/identities/authorize') {
     linkRequests++;oauthRole=role;
     assert.equal(url.searchParams.get('provider'),'google');assert.ok(url.searchParams.get('code_challenge'));assert.equal(url.searchParams.get('redirect_to'),'http://127.0.0.1:3021/auth/callback');
     response={url:'http://127.0.0.1:3021/auth/callback'+(oauthFailure?'?error_code='+oauthFailure:'?code=linked-fixture'),provider:'google'};
   }
   else if(url.pathname==='/auth/v1/authorize') {
     oauthLogins++;assert.equal(url.searchParams.get('provider'),'google');assert.ok(url.searchParams.get('code_challenge'));
     if(oauthLoginRole)oauthRole=oauthLoginRole;
     status=302;redirect='http://127.0.0.1:3021/auth/callback?code=returning-fixture';
   }
   else if(url.pathname==='/auth/v1/token') {
     role=url.searchParams.get('grant_type')==='pkce'?oauthRole:payload.refresh_token?.replace('refresh-','');
     if(url.searchParams.get('grant_type')==='pkce') {assert.ok(payload.code_verifier);googleUsers.add(role);await db.exec('reset role');await db.query("update auth.users set is_anonymous=false,email='google-owner@example.test',email_confirmed_at=now() where id=$1",[ids[role]]);}
     response={access_token:tokenFor(role),refresh_token:'refresh-'+role,token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,user:userFor(role)};
   }
   else if(url.pathname==='/auth/v1/user')response=userFor(role);
   else if(url.pathname==='/auth/v1/logout'){status=204;response=null;}
   else if(url.pathname.startsWith('/rest/v1/')) {
    await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[role?ids[role]:'']);await db.exec('set role '+(role?'authenticated':'anon'));
    if(url.pathname.endsWith('/rpc/mentoring_visitor_register'))response=(await db.query('select mentoring_visitor_register($1) as result',[payload.p_email])).rows[0].result;
    else if(url.pathname.endsWith('/rpc/mentoring_register_professional'))response=(await db.query('select mentoring_register_professional($1::jsonb,$2) as result',[JSON.stringify(payload.p_data),payload.p_target])).rows[0].result;
    else if(url.pathname.endsWith('/rpc/mentoring_match_state'))response=(await db.query('select mentoring_match_state() as result')).rows[0].result;
    else if(url.pathname.endsWith('/rpc/mentoring_expert_state')) {
      if(expertEnabled)response=(await db.query('select mentoring_expert_state() as result')).rows[0].result;
      else {status=404;response={code:'PGRST202',message:'Could not find the function mentoring_expert_state'};}
    }
    else if(url.pathname.endsWith('/rpc/mentoring_expert_action'))response=(await db.query('select mentoring_expert_action($1,$2,$3::jsonb) as result',[payload.p_action,payload.p_id,JSON.stringify(payload.p_data)])).rows[0].result;
    else if(url.pathname.endsWith('/alumni_profiles'))response=(await db.query('select mentoring_expert_state() as result')).rows[0].result.expertProfiles.map(profile=>Object.fromEntries(Object.entries(profile).filter(([key])=>!['mentor_id','mentor_active'].includes(key))));
    else if(url.pathname.endsWith('/rpc/mentoring_dashboard_state')){
      if(dashboardEnabled)response=(await db.query('select mentoring_dashboard_state() as result')).rows[0].result;
      else {status=404;response={code:'PGRST202',message:'Could not find the function mentoring_dashboard_state'};}
    }
    else if(url.pathname.endsWith('/rpc/mentoring_dashboard_action'))response=(await db.query('select mentoring_dashboard_action($1,$2,$3::jsonb) as result',[payload.p_action,payload.p_id,JSON.stringify(payload.p_data)])).rows[0].result;
    else if(url.pathname.endsWith('/rpc/mentoring_match_action'))response=(await db.query('select mentoring_match_action($1,$2,$3::jsonb) as result',[payload.p_action,payload.p_id,JSON.stringify(payload.p_data)])).rows[0].result;
    else if(url.pathname.endsWith('/rpc/mentoring_state'))response=(await db.query('select mentoring_state() as result')).rows[0].result;
    else if(url.pathname.endsWith('/rpc/mentoring_action'))response=(await db.query('select mentoring_action($1,$2,$3::jsonb) as result',[payload.p_action,payload.p_id,JSON.stringify(payload.p_data)])).rows[0].result;
    else if(url.pathname.endsWith('/talent_directory'))response=(await db.query('select * from talent_directory')).rows;
    else if(url.pathname.endsWith('/email_gate_log')) {
      if(payload.email==='fail@example.test'){status=503;response={message:'Synthetic tracking failure'};}
      else {await db.query('insert into email_gate_log(email,page) values($1,$2)',[payload.email,payload.page]);status=201;response=null;}
    }
    else throw Error('Unexpected REST request '+url.pathname);
   } else if(url.pathname.startsWith('/storage/v1/object/sign/'))response={signedURL:'/object/sign/mentoring-files/test?token=fixture'};
   else throw Error('Unexpected Supabase request '+url.pathname);
  }catch(err){status=400;response={message:err.message,code:err.code||'TEST'};}
  await send('Fetch.fulfillRequest',{requestId:params.requestId,responseCode:status,responseHeaders:[...(redirect?[{name:'location',value:redirect}]:[]),{name:'content-type',value:'application/json'},{name:'access-control-allow-origin',value:'http://127.0.0.1:3021'},{name:'access-control-allow-headers',value:'authorization,apikey,content-type,x-client-info,x-supabase-api-version,accept-profile,content-profile,prefer,range'},{name:'access-control-allow-methods',value:'GET,POST,PUT,DELETE,OPTIONS'}],body:response===null?'':Buffer.from(JSON.stringify(response)).toString('base64')});
 }
 socket.onmessage=event=>{const msg=JSON.parse(event.data);if(msg.id){const p=pending.get(msg.id);pending.delete(msg.id);msg.error?p.reject(Error(msg.error.message)):p.resolve(msg.result);}else if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.exception?.description||msg.params.exceptionDetails.text);else if(msg.method==='Fetch.requestPaused'){dbQueue=dbQueue.then(()=>intercept(msg.params)).catch(e=>errors.push(e.message));}};
 const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
 const wait=async expression=>{for(let i=0;i<100;i++){if(await evaluate(expression))return;await sleep(100);}throw Error('Timeout '+expression+' '+await evaluate('document.body.innerText.slice(-1600)')+' '+errors.join(';'));};
 const check=(name,value)=>{assert.ok(value,name);checks.push(name);console.log('BROWSER PASS',name);};
 const click=async label=>{await evaluate(`Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()===${JSON.stringify(label)})?.click()`);if(label==='Keluar'){await sleep(150);await evaluate(`Array.from(document.querySelectorAll('dialog button')).find(b=>b.textContent.trim()==='Keluar dari perangkat ini')?.click()`);}};
 const enter=async email=>{await wait(`!!document.querySelector('input[name=email]')`);await evaluate(`document.querySelector('input[name=email]').value=${JSON.stringify(email)};document.querySelector('input[name=email]').form.requestSubmit()`);};
 const mentoring=async()=>{await send('Page.navigate',{url:'http://127.0.0.1:3021/talent-pool/mentoring'});await wait(`!!Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Program & mentor')`);};
 await send('Runtime.enable');await send('Page.enable');await send('Fetch.enable',{patterns:[{urlPattern:'*supabase.co*'}]});
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url:'http://127.0.0.1:3021/talent-pool'});
 await wait(`!!document.querySelector('input[name=email]')`);
 check('Visitor gate requires only an email',await evaluate(`!document.querySelector('input[type=password]')&&!document.querySelector('input[name=token]')`));
 await enter('ADMIN@example.test');await wait(`document.body.innerText.includes('Temukan talenta. Bangun peluang.')`);
 await dbQueue;await db.exec('reset role');const logs=(await db.query('select email,page from email_gate_log')).rows;
 check('Email is normalized and stored in real tracking table',logs.some(r=>r.email==='admin@example.test'&&r.page==='talent-pool'));
 check('Directory opens without creating an Auth account or sending email',guestRequests===0&&mailRequests===0);
 await mentoring();check('Mentoring opens directly using the saved visitor email',guestRequests===1&&mailRequests===0);
 check('Mentee dashboard explains the pause without an invitation to choose',await evaluate(`document.body.innerText.includes('Pemilihan mentor oleh mentee belum dibuka')&&!document.body.innerText.includes('Temukan mentor yang cocok')`));
 check('Real mentee dashboard starts with own empty summary',await evaluate(`document.querySelector('[data-mentee-kpi=status] strong').textContent==='Belum mengajukan'&&document.querySelector('[data-mentee-kpi=sessions] strong').textContent==='0'`));
 check('Typing admin email does not grant administrator controls',await evaluate(`!Array.from(document.querySelectorAll('button')).some(b=>b.textContent==='Pengelola')`));
 await click('Profil saya');await wait(`!!document.querySelector('input[name=nama]')`);
 await evaluate(`Array.from(document.querySelectorAll('label')).find(label=>label.textContent==='Supply Chain & Logistics').querySelector('input').click()`);
 await evaluate(`{const f=document.querySelector('input[name=nama]').form;f.elements.nama.value='Browser Visitor';f.elements.no_hp.value='123';f.elements.consent.checked=true;f.requestSubmit();}`);
 await wait(`document.body.innerText.includes('Perubahan berhasil disimpan.')`);
 check('Guest profile saves to shared Talent Pool database',await evaluate(`document.body.innerText.includes('Browser Visitor')`));
 await click('Rencana saya');await click('Tambah langkah');await wait(`!!document.querySelector('dialog[open]')`);
 await evaluate(`document.querySelector('dialog input[name=title]').value='Visitor browser task';document.querySelector('dialog form').requestSubmit()`);
 await wait(`document.body.innerText.includes('Visitor browser task')`);check('Visitor mentoring task persists',true);

 await click('Cari mentor');await wait(`document.body.innerText.includes('Temukan mentor yang cocok')`);
 check('Mentor matching uses mentee profile interests',await evaluate(`document.querySelector('article h3').textContent==='Supply Chain Mentor'&&document.querySelector('article').textContent.includes('Sesuai minat: Supply Chain & Logistics')`));
 check('Mentee sees availability and experience before choosing',await evaluate(`document.querySelector('article').textContent.includes('1 slot tersedia')&&document.querySelector('article').textContent.includes('Sabtu 09.00 WIB')`));
 await evaluate(`{const input=document.querySelector('input[placeholder="Nama atau keahlian…"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'does-not-exist');input.dispatchEvent(new Event('input',{bubbles:true}));}`);
 await wait(`document.body.innerText.includes('0 mentor ditemukan')`);check('Search has an explicit no-match state',true);
 await evaluate(`{const input=document.querySelector('input[placeholder="Nama atau keahlian…"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'');input.dispatchEvent(new Event('input',{bubbles:true}));}`);
 await wait(`!!document.querySelector('article')`);
 check('Mentor selection is paused and cannot open a request form',await evaluate(`{const b=Array.from(document.querySelector('article').querySelectorAll('button')).find(b=>b.textContent==='Pemilihan mentor belum dibuka');b.click();Boolean(b.disabled&&!document.querySelector('dialog[open]'));}`));
 await legacyRequest('browser1',expertIds.supply,'Browser supply chain request');
 await send('Page.reload');await wait(`!!Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Pengajuan mentor')`);await click('Pengajuan mentor');
 check('Existing pending requests remain accessible during pause',await evaluate(`document.body.innerText.includes('Menunggu persetujuan')&&!Array.from(document.querySelectorAll('button')).some(b=>b.textContent==='Tinjau pengajuan')`));
 const sessionKey=await evaluate(`Object.keys(localStorage).find(key=>key.startsWith('sb-')&&key.endsWith('-auth-token'))`);
 const originalSession=await evaluate(`localStorage.getItem(${JSON.stringify(sessionKey)})`);
 const switchFixture=async(role,email,serialized)=>{
   const session=serialized||JSON.stringify({access_token:tokenFor(role),refresh_token:'refresh-'+role,token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,user:userFor(role)});
   await evaluate(`localStorage.setItem(${JSON.stringify(sessionKey)},${JSON.stringify(session)});localStorage.setItem('kati_gate_email',${JSON.stringify(email)});localStorage.setItem('kati_gate_ts',String(Date.now()));`);
   await send('Page.reload');await wait(`!!Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Program & mentor')`);
 };
 await switchFixture('outsider','outsider@example.test');
 check('Approved mentor lands on four real KPI cards',await evaluate(`document.querySelectorAll('[data-kpi]').length===4&&document.querySelector('[data-kpi=pending] strong').textContent==='1'`));
 await click('Lihat profil');await wait(`!!document.querySelector('[aria-label="Detail mentee"]')`);
 check('Mentor sees selected mentee profile and purpose',await evaluate(`document.querySelector('[aria-label="Detail mentee"]').textContent.includes('Browser supply chain request')`));
 await click('Terima');
 await wait(`!!document.querySelector('dialog[open]')`);
 await evaluate(`{const f=document.querySelector('dialog form');f.elements.note.value='Mentor accepts requested goals';f.requestSubmit();}`);
 await wait(`document.body.innerText.includes('Mentor accepts requested goals')&&!document.querySelector('dialog[open]')`);
 check('Mentor accepts mentee before arranging a meeting',await evaluate(`document.querySelector('[data-kpi=active] strong').textContent.startsWith('1')`));
 const priorSessions=await evaluate(`Number(document.querySelector('[data-kpi=sessions] strong').textContent)`);
 const wibInput=stamp=>new Date(stamp+7*3600000).toISOString().slice(0,16);
 for(const stamp of [Date.now()-600000,Date.now()+86400000]){
   await click('Atur jadwal');await wait(`!!document.querySelector('dialog input[name=starts_at]')`);
   await evaluate(`{const f=document.querySelector('dialog form');f.elements.topic.value='Browser review CV';f.elements.starts_at.value=${JSON.stringify(wibInput(stamp))};f.elements.meeting_url.value='https://meet.example.test/browser';f.requestSubmit();}`);
   await wait(`!document.querySelector('dialog[open]')`);
 }
 check('Scheduling alone does not increase completed session KPI',await evaluate(`Number(document.querySelector('[data-kpi=sessions] strong').textContent)===${priorSessions}`));
 await click('Pengingat');await click('Buka sesi');await wait(`!!document.querySelector('[aria-label="Detail sesi pengingat"]')`);
 check('Reminder opens the session with real mentor controls and personal calendar actions',await evaluate(`{const panel=document.querySelector('[aria-label="Detail sesi pengingat"]');const a=panel.querySelector('a[href^="https://calendar.google.com/"]');Boolean(a&&new URL(a.href).searchParams.get('details').includes('https://meet.example.test/browser')&&panel.textContent.includes('Ubah jadwal')&&panel.textContent.includes('tidak diperbarui otomatis'));}`));
 await switchFixture('browser1','admin@example.test',originalSession);
 await evaluate(`Array.from(document.querySelector('[aria-label="Sesi menunggu pencatatan"]').querySelectorAll('button')).find(b=>b.textContent==='Konfirmasi hadir').click()`);await wait(`!!document.querySelector('dialog[open]')`);
 await evaluate(`{const f=document.querySelector('dialog form');f.querySelector('input[type=checkbox]').checked=true;f.requestSubmit();}`);await wait(`!document.querySelector('dialog[open]')`);
 check('Mentee confirms actual session through secured RPC',await evaluate(`document.querySelector('[aria-label="Sesi menunggu pencatatan"]').textContent.includes('Bersedia hadir')`));
 await switchFixture('outsider','outsider@example.test');await click('Browser Visitor');
 await click('Tandai sesi terlaksana');await wait(`!!document.querySelector('dialog textarea[name=note]')`);
 await evaluate(`{const f=document.querySelector('dialog form');f.elements.note.value='Browser session notes and next steps';f.elements.task_title.value='Revise browser CV';f.elements.task_due_at.value=${JSON.stringify(wibInput(Date.now()+172800000))};f.requestSubmit();}`);
 await wait(`document.body.innerText.includes('Browser session notes and next steps')&&!document.querySelector('dialog[open]')`);
 check('Marking a held session updates KPI once',await evaluate(`Number(document.querySelector('[data-kpi=sessions] strong').textContent)===${priorSessions+1}`));
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 check('Mobile mentor dashboard has no horizontal overflow',await evaluate(`document.documentElement.scrollWidth<=innerWidth`));
 if(process.env.DASHBOARD_SCREENSHOT_PATH){const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});fs.writeFileSync(process.env.DASHBOARD_SCREENSHOT_PATH,Buffer.from(shot.data,'base64'));}
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 await send('Page.reload');await wait(`!!document.querySelector('[data-kpi=sessions] strong')`);
 check('Dashboard KPI persists after reload',await evaluate(`Number(document.querySelector('[data-kpi=sessions] strong').textContent)===${priorSessions+1}`));
 await switchFixture('browser1','admin@example.test',originalSession);
 check('Real mentee dashboard shows only own mentor sessions',await evaluate(`document.querySelector('[data-mentee-kpi=sessions] strong').textContent==='1'&&document.body.innerText.includes('Browser session notes and next steps')&&!document.body.innerText.includes('Month boundary session')`));
 check('Mentee can export the pending follow-up deadline without exporting private session notes',await evaluate(`Array.from(document.querySelectorAll('a[href^="https://calendar.google.com/"]')).some(a=>{const p=new URL(a.href).searchParams;return p.get('text')==='Tenggat: Revise browser CV'&&!p.get('details').includes('Browser session notes');})`));
 await click('Kirim progres & hasil');await wait(`!!document.querySelector('dialog[open]')`);await evaluate(`{const f=document.querySelector('dialog form');f.elements.note.value='CV improved but final bullet needs help';f.elements.result_url.value='https://example.test/browser-cv1';f.requestSubmit();}`);await wait(`!document.querySelector('dialog[open]')`);
 await switchFixture('outsider','outsider@example.test');check('Mentor inbox contains submitted follow-up',await evaluate(`document.querySelector('[aria-label="Hasil menunggu tinjauan"]').textContent.includes('Revise browser CV')`));await click('Buka hasil');await click('Tinjau hasil mentee');await wait(`!!document.querySelector('dialog[open]')`);await evaluate(`{const f=document.querySelector('dialog form');f.elements.decision.value='revision';f.elements.note.value='Please quantify final bullet';f.requestSubmit();}`);await wait(`!document.querySelector('dialog[open]')`);
 await switchFixture('browser1','admin@example.test',originalSession);await click('Kirim perbaikan');await wait(`!!document.querySelector('dialog[open]')`);await evaluate(`{const f=document.querySelector('dialog form');f.elements.note.value='All bullets quantified';f.elements.result_url.value='https://example.test/browser-cv2';f.requestSubmit();}`);await wait(`!document.querySelector('dialog[open]')`);
 await switchFixture('outsider','outsider@example.test');await click('Buka hasil');await click('Tinjau hasil mentee');await wait(`!!document.querySelector('dialog[open]')`);await evaluate(`{const f=document.querySelector('dialog form');f.elements.note.value='CV now ready';f.requestSubmit();}`);await wait(`!document.querySelector('dialog[open]')`);
 await switchFixture('browser1','admin@example.test',originalSession);check('Revision and final approval preserve four history entries',await evaluate(`document.body.innerText.includes('CV now ready')&&document.body.innerText.includes('Riwayat pengiriman & tinjauan (4)')`));
 await click('Pengajuan mentor');
 await evaluate(`document.querySelector('details').open=true`);
 check('Mentee sees saved session notes and meeting link without edit controls',await evaluate(`document.body.innerText.includes('Browser session notes and next steps')&&!!document.querySelector('a[href="https://meet.example.test/browser"]')&&!Array.from(document.querySelectorAll('button')).some(b=>b.textContent==='Ubah jadwal')`));
 await click('Cari mentor');check('Accepted request replaces duplicate-apply button',await evaluate(`Array.from(document.querySelectorAll('article')).find(a=>a.textContent.includes('Supply Chain Mentor')).textContent.includes('Lihat pendampingan')`));
 await click('Pengajuan mentor');await click('Batalkan pengajuan');await wait(`!!document.querySelector('dialog[open]')`);
 await evaluate(`{const f=document.querySelector('dialog form');f.querySelector('input[type=checkbox]').checked=true;f.requestSubmit();}`);
 await wait(`document.body.innerText.includes('Dibatalkan mentee')&&!document.querySelector('dialog[open]')`);check('Mentee can cancel direct mentoring',true);
 await dbQueue;await db.exec('reset role');
 const savedMeetings=(await db.query('select s.status,s.note from mentoring_meetings s join mentoring_requests r on r.id=s.request_id where r.participant_id=$1',[ids.browser1])).rows;
 check('Mentee cancellation preserves held session and cancels future meeting',savedMeetings.some(m=>m.status==='completed'&&m.note==='Browser session notes and next steps')&&savedMeetings.some(m=>m.status==='cancelled'));
 const finalRequest=await legacyRequest('participant',expertIds.supply,'Finish browser mentoring','Logistics');
 await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[ids.outsider]);await db.exec('set role authenticated');
 await db.query("select mentoring_match_action('request_review',$1,$2::jsonb)",[finalRequest,JSON.stringify({decision:'accepted',note:'Ready for completion'})]);
 await switchFixture('outsider','outsider@example.test');
 const completedBefore=await evaluate(`Number(document.querySelector('[data-kpi=completed] strong').textContent)`);
 await evaluate(`document.querySelector('[aria-label="Mentee saya"] tbody button').click()`);await click('Selesaikan pendampingan');await wait(`!!document.querySelector('dialog[open]')`);
 await evaluate(`{const f=document.querySelector('dialog form');f.elements.note.value='Browser mentoring goal achieved';f.querySelector('input[type=checkbox]').checked=true;f.requestSubmit();}`);
 await wait(`!document.querySelector('dialog[open]')&&document.querySelector('[data-kpi=active] strong').textContent.startsWith('0')`);
 check('Finishing mentorship updates active and completed KPI',await evaluate(`Number(document.querySelector('[data-kpi=completed] strong').textContent)===${completedBefore+1}`));
 dashboardEnabled=false;await send('Page.reload');await wait(`document.body.innerText.includes('Pencatatan jadwal dan sesi sedang disiapkan')`);
 check('Missing dashboard migration preserves existing mentoring access',await evaluate(`document.querySelector('[data-kpi=sessions] strong').textContent==='—'&&!!document.querySelector('[aria-label="Mentee saya"]')`));dashboardEnabled=true;
 await switchFixture('admin','admin@example.test');await click('Pengelola');await click('Daftarkan mentor');await wait(`!!document.querySelector('select[name=target_user_id]')`);
 await evaluate(`Array.from(document.querySelectorAll('dialog label')).find(label=>label.textContent==='PPIC').querySelector('input').click()`);
 await evaluate(`{const s=document.querySelector('select[name=target_user_id]');s.value=${JSON.stringify(ids.admin)};s.dispatchEvent(new Event('change',{bubbles:true}));}`);
 await wait(`document.querySelector('input[name=nama]').value==='admin'`);
 await evaluate(`{const f=document.querySelector('dialog form');f.elements.jabatan.value='Director';f.elements.perusahaan.value='Example Factory';f.elements.consent.checked=true;f.requestSubmit();}`);
 await wait(`!document.querySelector('dialog[open]')`);check('Administrator registers an existing Talent Pool profile as a pending mentor',await evaluate(`document.body.innerText.includes('Didaftarkan oleh pengelola')`));
 await switchFixture('browser1','admin@example.test',originalSession);
 await send('Page.navigate',{url:'http://127.0.0.1:3021/talent-pool/mentoring?expert='+expertIds.unlinked});
 await wait(`document.body.innerText.includes('Menampilkan expert yang Anda pilih')&&!!document.querySelector('article')`);
 check('Expert deep link preserves catalog choice in the existing visitor session',await evaluate(`document.querySelectorAll('article').length===1&&document.querySelector('article h3').textContent==='Engineering Expert'`)&&guestRequests===1);
 check('Unlinked expert has no invented slots or active status',await evaluate(`document.querySelector('article').textContent.includes('Konfirmasi melalui pengelola')&&!document.querySelector('article').textContent.includes('slot tersedia')`));
 check('Expert deep link cannot reopen mentor selection',await evaluate(`Array.from(document.querySelectorAll('article button')).some(b=>b.textContent==='Pemilihan mentor belum dibuka'&&b.disabled)`));
 await legacyRequest('browser1',expertIds.unlinked,'Browser unlinked expert request','Engineering');
 await switchFixture('admin','admin@example.test');await click('Pengajuan mentor');await wait(`document.body.innerText.includes('Browser unlinked expert request')`);
 await click('Hubungkan akun expert');await wait(`document.body.innerText.includes('Hubungkan Profile Expert/Mentor')`);
 await click('Hubungkan akun mentor');await wait(`!!document.querySelector('dialog select[name=mentor_id]')`);
 await evaluate(`{const f=document.querySelector('dialog form');f.elements.mentor_id.value=${JSON.stringify(ids.mentor)};f.querySelector('input[type=checkbox]').checked=true;f.requestSubmit();}`);
 await wait(`!document.querySelector('dialog[open]')&&!Array.from(document.querySelectorAll('button')).some(b=>b.textContent==='Hubungkan akun mentor')`);
 check('Operator explicitly connects a curated expert to a reviewed mentor account',await evaluate(`Array.from(document.querySelectorAll('span')).filter(s=>s.textContent==='Akun mentor terhubung').length===2`));
 await switchFixture('mentor','mentor@example.test');await click('Pengajuan mentor');await wait(`document.body.innerText.includes('Browser unlinked expert request')`);
 await click('Tinjau pengajuan');await wait(`!!document.querySelector('dialog[open]')`);
 await evaluate(`{const f=document.querySelector('dialog form');f.elements.decision.value='accepted';f.elements.note.value='Expert agrees to mentoring';f.requestSubmit();}`);
 await wait(`!document.querySelector('dialog[open]')&&document.body.innerText.includes('Expert agrees to mentoring')`);
 await switchFixture('browser1','admin@example.test',originalSession);await click('Pengajuan mentor');
 check('Mentee sees the selected expert and real mentor approval',await evaluate(`document.body.innerText.includes('Engineering Expert')&&document.body.innerText.includes('Expert agrees to mentoring')`));
 await click('Batalkan pengajuan');await wait(`!!document.querySelector('dialog[open]')`);
 await evaluate(`{const f=document.querySelector('dialog form');f.querySelector('input[type=checkbox]').checked=true;f.requestSubmit();}`);
 await wait(`!document.querySelector('dialog[open]')&&!Array.from(document.querySelectorAll('button')).some(b=>b.textContent==='Batalkan pengajuan')`);
 expertEnabled=false;await send('Page.reload');await wait(`!!Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Cari mentor')`);await click('Cari mentor');
 await click('Lihat semua expert');await wait(`document.querySelectorAll('article').length===2`);
 check('Missing expert migration still cannot reopen selection',await evaluate(`Array.from(document.querySelectorAll('article button')).filter(b=>b.textContent==='Pemilihan mentor belum dibuka'&&b.disabled).length===2`));
 expertEnabled=true;await send('Page.reload');await wait(`!!Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Cari mentor')`);await click('Cari mentor');await click('Lihat semua expert');
 await click('Daftar sebagai mentor');await wait(`!!document.querySelector('dialog input[name=jabatan]')`);
 check('Mentor registration explains automatic public profile publication',await evaluate(`document.querySelector('dialog').textContent.includes('otomatis tampil di Profile Expert/Mentor')`));
 await evaluate(`Array.from(document.querySelectorAll('dialog label')).find(label=>label.textContent==='PPIC').querySelector('input').click()`);
 check('Mentor form has no CV, final project or mandatory professional reference',await evaluate(`!document.querySelector('dialog input[type=file]')&&!document.querySelector('dialog [name=final_project]')&&!document.querySelector('dialog [name=linkedin_url]').required&&!document.querySelector('dialog [name=experience]').required`));
 await evaluate(`{const f=document.querySelector('dialog form');f.elements.jabatan.value='Operations Manager';f.elements.perusahaan.value='Example Manufacturer';f.elements.consent.checked=true;f.requestSubmit();}`);
 await wait(`!document.querySelector('dialog[open]')&&document.body.innerText.includes('Perubahan berhasil disimpan')`);
 await switchFixture('admin','admin@example.test');await click('Pengelola');
 const reviewVisitor=async()=>{await evaluate(`Array.from(document.querySelectorAll('article')).find(a=>a.querySelector('h3')?.textContent==='Browser Visitor').querySelector('button').click()`);await wait(`!!document.querySelector('dialog[open]')`);};
 for(let step=0;step<2;step++) {await reviewVisitor();await evaluate(`{const f=document.querySelector('dialog form');f.elements.note.value='Identity and experience checked';f.requestSubmit();}`);await wait(`!document.querySelector('dialog[open]')`);}
 await reviewVisitor();
 check('Final review offers automatic publication by default',await evaluate(`document.querySelector('dialog').textContent.includes('Persetujuan akhir mentor')&&document.querySelector('dialog').textContent.includes('Setujui & terbitkan profil')`));
 await evaluate(`{const f=document.querySelector('dialog form');f.elements.note.value='Ready for public mentor directory';f.requestSubmit();}`);
 await wait(`!document.querySelector('dialog[open]')&&document.body.innerText.includes('Profile Expert/Mentor sudah terbit')`);
 await dbQueue;await db.exec('reset role');
 const published=(await db.query('select a.id,a.nama from alumni_profiles a join mentoring_expert_links l on l.expert_id=a.id::text where l.mentor_id=$1',[ids.browser1])).rows;
 check('One approval creates exactly one linked expert from the mentor profile',published.length===1&&published[0].nama==='Browser Visitor');
 await switchFixture('participant','participant@example.test');await click('Cari mentor');await click('Lihat semua expert');
 await wait(`Array.from(document.querySelectorAll('article')).some(a=>a.querySelector('h3')?.textContent==='Browser Visitor')`);
 check('Newly approved mentor is visible but selection stays paused',await evaluate(`Array.from(document.querySelectorAll('article')).find(a=>a.querySelector('h3')?.textContent==='Browser Visitor').textContent.includes('Pemilihan mentor belum dibuka')`));
 await switchFixture('browser1','admin@example.test',originalSession);await click('Cari mentor');await click('Lihat semua expert');
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 check('Mobile mentor directory has no horizontal overflow',await evaluate(`document.documentElement.scrollWidth<=innerWidth`));
 const mentorShot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});fs.writeFileSync(path.join(work,'mentor-directory-mobile.png'),Buffer.from(mentorShot.data,'base64'));
 if(process.env.MENTOR_SCREENSHOT_PATH)fs.writeFileSync(process.env.MENTOR_SCREENSHOT_PATH,Buffer.from(mentorShot.data,'base64'));
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url:'http://127.0.0.1:3021/talent-pool'});await wait(`document.body.innerText.includes('Temukan talenta. Bangun peluang.')`);
 check('Returning to directory does not ask for email again',await evaluate(`!document.querySelector('input[name=email]')`));
 await mentoring();await click('Rencana saya');check('Returning to mentoring reuses session and data',guestRequests===1&&await evaluate(`document.body.innerText.includes('Visitor browser task')`));
 await send('Page.reload');await wait(`!!Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Rencana saya')`);await click('Rencana saya');
 check('Guest data survives browser reload',guestRequests===1&&await evaluate(`document.body.innerText.includes('Visitor browser task')`));
 await send('Page.navigate',{url:'http://127.0.0.1:3021/talent-pool/edit'});await wait(`!!document.querySelector('input[name=nama]')`);
 check('Profile editing shares guest session',await evaluate(`document.querySelector('input[name=nama]').value==='Browser Visitor'`));
 await click('Keluar');await wait(`!!document.querySelector('input[name=email]')`);
 await send('Page.navigate',{url:'http://127.0.0.1:3021/talent-pool'});await wait(`!!document.querySelector('input[name=email]')`);check('Leaving clears visitor gate across pages',true);
 await enter('admin@example.test');await wait(`document.body.innerText.includes('Temukan talenta. Bangun peluang.')`);await mentoring();
 await click('Rencana saya');check('A new visitor session with same email cannot read previous private data',guestRequests===2&&!await evaluate(`document.body.innerText.includes('Visitor browser task')`));
 await click('Keluar');await wait(`!!document.querySelector('input[name=email]')`);
 await enter('fail@example.test');await wait(`document.body.innerText.includes('Email belum berhasil dicatat')`);
 check('Tracking failure does not falsely report successful registration',await evaluate(`!!document.querySelector('input[name=email]')`));
 guestEnabled=false;await enter('waiting@example.test');await wait(`document.body.innerText.includes('Penyimpanan mentoring sedang diaktifkan')`);
 check('Unavailable guest provider never falls back to email verification',await evaluate(`!document.querySelector('input[name=token]')&&!document.querySelector('input[type=password]')`));
 await send('Page.navigate',{url:'http://127.0.0.1:3021/talent-pool'});await wait(`document.body.innerText.includes('Temukan talenta. Bangun peluang.')`);
 check('Tracking-only directory remains usable before guest provider is enabled',true);
 guestEnabled=true;await mentoring();check('Guest persistence becomes usable after activation',true);
 await click('Keluar');await wait(`!!document.querySelector('input[name=email]')`);
 await evaluate(`localStorage.setItem('kati_gate_email','legacy@example.test');localStorage.setItem('kati_gate_ts',String(Date.now()));localStorage.setItem('kati_gate_gform_verified','true')`);
 await send('Page.navigate',{url:'http://127.0.0.1:3021/talent-pool'});await wait(`document.body.innerText.includes('Temukan talenta. Bangun peluang.')`);
 check('Existing Alumnova visitor registration is reused',await evaluate(`!document.querySelector('input[name=email]')`));
 await mentoring();await click('Keluar');await wait(`!!document.querySelector('input[name=email]')`);
 // Exercise the real Supabase client and callback with synthetic OAuth responses.
 googleEnabled=false;await click('Masuk dengan Google');await wait(`document.body.innerText.includes('Login Google belum diaktifkan')`);
 check('Disabled Google provider stays on the gate with a clear activation message',oauthLogins===0&&linkRequests===0);googleEnabled=true;
 await enter('contact-before-google@example.test');await wait(`!!Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Rencana saya')`);
 await click('Cari mentor');await click('Daftar sebagai mentor');await wait(`!!document.querySelector('dialog input[name=jabatan]')`);
 check('New mentor can register directly without filling the long Talent Pool form',await evaluate(`!document.querySelector('dialog [name=no_hp]')&&!document.querySelector('dialog [name=cv]')&&!document.querySelector('dialog [name=final_project]')`));
 await evaluate(`Array.from(document.querySelectorAll('dialog label')).find(label=>label.textContent==='PPIC').querySelector('input').click()`);
 await evaluate(`{const f=document.querySelector('dialog form');f.elements.nama.value='New Executive';f.elements.jabatan.value='General Manager';f.elements.perusahaan.value='Executive Company';f.elements.consent.checked=true;f.requestSubmit();}`);
 await wait(`!document.querySelector('dialog[open]')&&document.body.innerText.includes('New Executive')`);
 await click('Rencana saya');await click('Tambah langkah');await wait(`!!document.querySelector('dialog[open]')`);
 await evaluate(`document.querySelector('dialog input[name=title]').value='Keep through Google';document.querySelector('dialog form').requestSubmit()`);
 await wait(`document.body.innerText.includes('Keep through Google')`);
 oauthFailure='identity_already_exists';await click('Hubungkan Google');await wait(`document.body.innerText.includes('Google ini sudah terhubung ke akun Alumnova lain')`);
 await mentoring();await click('Rencana saya');
 check('Failed Google link preserves the visitor session and private history',await evaluate(`document.body.innerText.includes('Keep through Google')`));
 oauthFailure='';const guestsBeforeGoogle=guestRequests;
 await click('Hubungkan Google');await wait(`document.body.innerText.includes('Akun terhubung')`);await click('Rencana saya');
 await wait(`document.body.innerText.includes('Keep through Google')&&document.body.innerText.includes('google-owner@example.test')`);
 check('Google link keeps the same private history and replaces tracking email with verified email',await evaluate(`document.body.innerText.includes('Keep through Google')&&document.body.innerText.includes('google-owner@example.test')`));
 check('Google link does not create another guest or silently sign in to a different account',guestRequests===guestsBeforeGoogle&&linkRequests===2&&oauthLogins===0);
 await evaluate(`Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Keluar').click()`);await wait(`!!document.querySelector('input[name=email]')`);
 await evaluate(`localStorage.clear();sessionStorage.clear()`);await send('Page.reload');await wait(`!!Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Masuk dengan Google')`);
 await click('Masuk dengan Google');await wait(`document.body.innerText.includes('Akun terhubung')`);await click('Rencana saya');
 check('Google login from empty browser storage restores the same account and private history',oauthLogins===1&&guestRequests===guestsBeforeGoogle&&await evaluate(`document.body.innerText.includes('Keep through Google')`));
 // Reproduce identity_already_exists: another visitor session tries to link this Google.
 oauthLoginRole=oauthRole;
 await click('Keluar');await wait(`!!document.querySelector('input[name=email]')`);
 await enter('second-visitor@example.test');await wait(`!!Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Rencana saya')`);
 const secondGuestRole='browser'+guestRequests;
 await click('Rencana saya');await click('Tambah langkah');await wait(`!!document.querySelector('dialog[open]')`);
 await evaluate(`document.querySelector('dialog input[name=title]').value='Separate visitor private task';document.querySelector('dialog form').requestSubmit()`);
 await wait(`document.body.innerText.includes('Separate visitor private task')`);
 oauthFailure='identity_already_exists';const loginsBeforeConflict=oauthLogins,linksBeforeConflict=linkRequests;
 await click('Hubungkan Google');await wait(`document.body.innerText.includes('Akun Google Anda sudah terdaftar')`);
 check('Existing Google conflict offers recovery without silently switching accounts',oauthLogins===loginsBeforeConflict&&linkRequests===linksBeforeConflict+1&&await evaluate(`!!Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Masuk ke akun Google saya')`));
 await click('Masuk ke akun Google saya');await wait(`!!document.querySelector('[aria-label="Konfirmasi masuk akun Google"]')`);
 await click('Tetap di sesi ini');
 check('Cancelling account switch retains the guest identity and never starts OAuth',oauthLogins===loginsBeforeConflict&&await evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(sessionKey)})).user.id===${JSON.stringify(ids[secondGuestRole])}`));
 await click('Masuk ke akun Google saya');await click('Lanjut masuk dengan Google');
 await wait(`document.body.innerText.includes('Akun terhubung')`);await click('Rencana saya');await wait(`document.body.innerText.includes('Keep through Google')`);
 check('Conflict recovery signs in to the existing Google account and its own history',oauthLogins===loginsBeforeConflict+1&&linkRequests===linksBeforeConflict+1&&await evaluate(`!document.body.innerText.includes('Separate visitor private task')&&JSON.parse(localStorage.getItem(${JSON.stringify(sessionKey)})).user.id===${JSON.stringify(ids[oauthLoginRole])}`));
 await dbQueue;await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[ids[secondGuestRole]]);await db.exec('set role authenticated');
 check('Switching accounts does not merge or delete the visitor records',(await db.query('select mentoring_state() as result')).rows[0].result.tasks.some(t=>t.title==='Separate visitor private task'));
 oauthFailure='';oauthLoginRole='';
 await click('Pengingat');check('Reminder dashboard is available for a returning Google account',await evaluate(`!!document.querySelector('[aria-label="Pengingat mentoring"]')`));
 await click('Keluar');await wait(`!!document.querySelector('input[name=email]')`);
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 check('Mobile visitor gate fits screen',await evaluate(`document.documentElement.scrollWidth<=innerWidth`));
 check('No email authentication request throughout all flows',mailRequests===0);
 check('No browser JavaScript exceptions',errors.length===0);
 const shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(work,'visitor-login-mobile.png'),Buffer.from(shot.data,'base64'));
 fs.writeFileSync(path.join(work,'visitor-browser-results.json'),JSON.stringify({checks,errors},null,2));
 console.log('Browser artifacts:',work);
 await Promise.race([send('Browser.close').catch(()=>{}), sleep(1000)]);
}
try{await main();}catch(e){console.error(e);process.exitCode=1;}finally{clearTimeout(fatalTimer);socket?.close();browser.kill();server.kill();await db.close();}
