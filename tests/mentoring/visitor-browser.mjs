import {db,ids} from './selection-security.mjs';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
const cwd=fileURLToPath(new URL('../../',import.meta.url)),work=fs.mkdtempSync(path.join(os.tmpdir(),'alumnova-auth-test-'));
let mailRequests=0,guestRequests=0,guestEnabled=true;
const fatalTimer=setTimeout(()=>{console.error('Browser test timeout');process.exit(1);},180000);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','3021'],{cwd,windowsHide:true,stdio:['ignore','pipe','pipe']});
let serverLog='';server.stdout.on('data',d=>serverLog+=d);server.stderr.on('data',d=>serverLog+=d);
const browser=spawn(process.env.CHROME_PATH || 'C:/Users/Asus/AppData/Local/Google/Chrome/Application/chrome.exe',['--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--remote-debugging-port=9232',`--user-data-dir=${path.join(work,'production-browser-profile-'+Date.now())}`,'about:blank'],{windowsHide:true,stdio:['ignore','pipe','pipe']});
let browserLog='';browser.stderr.on('data',d=>browserLog+=d);
let socket;const checks=[],errors=[];let dbQueue=Promise.resolve();
const guestEmails={};
function userFor(role){const guest=role.startsWith('browser');return {id:ids[role],email:guest?'':role+'@example.test',is_anonymous:guest,aud:'authenticated',role:'authenticated',email_confirmed_at:guest?null:'2026-01-01T00:00:00Z',created_at:'2026-01-01T00:00:00Z',app_metadata:{provider:guest?'anonymous':'email',providers:[]},user_metadata:guest?{tracking_email:guestEmails[role]}:{},identities:[]};}
function tokenFor(role){const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');return `${encode({alg:'HS256',typ:'JWT'})}.${encode({sub:ids[role],email:role+'@example.test',aud:'authenticated',role:'authenticated',iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600})}.test`;}
async function main(){
 for(let i=0;i<100;i++){try{await fetch('http://127.0.0.1:3021');break;}catch{await sleep(150);if(i===99)throw Error(serverLog);}}
 let targets;for(let i=0;i<80;i++){try{targets=await(await fetch('http://127.0.0.1:9232/json')).json();break;}catch{await sleep(150);}}
 if(!targets)throw Error(browserLog);
 socket=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>socket.addEventListener('open',r,{once:true}));
 let seq=0;const pending=new Map();
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});
 async function intercept(params){
  const req=params.request,url=new URL(req.url),payload=req.postData?JSON.parse(req.postData):{};
  let response={},status=200;
  let role;
  try{const auth=req.headers.Authorization||req.headers.authorization;const jwt=JSON.parse(Buffer.from(auth.split(' ')[1].split('.')[1],'base64url'));role=Object.keys(ids).find(k=>ids[k]===jwt.sub);}catch{}
  try{
   if(req.method==='OPTIONS')response={};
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
   else if(url.pathname==='/auth/v1/token') {role=payload.refresh_token?.replace('refresh-','');response={access_token:tokenFor(role),refresh_token:'refresh-'+role,token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,user:userFor(role)};}
   else if(url.pathname==='/auth/v1/user')response=userFor(role);
   else if(url.pathname==='/auth/v1/logout'){status=204;response=null;}
   else if(url.pathname.startsWith('/rest/v1/')) {
    await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[role?ids[role]:'']);await db.exec('set role '+(role?'authenticated':'anon'));
    if(url.pathname.endsWith('/rpc/mentoring_visitor_register'))response=(await db.query('select mentoring_visitor_register($1) as result',[payload.p_email])).rows[0].result;
    else if(url.pathname.endsWith('/rpc/mentoring_match_state'))response=(await db.query('select mentoring_match_state() as result')).rows[0].result;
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
  await send('Fetch.fulfillRequest',{requestId:params.requestId,responseCode:status,responseHeaders:[{name:'content-type',value:'application/json'},{name:'access-control-allow-origin',value:'http://127.0.0.1:3021'},{name:'access-control-allow-headers',value:'authorization,apikey,content-type,x-client-info,x-supabase-api-version,accept-profile,content-profile,prefer,range'},{name:'access-control-allow-methods',value:'GET,POST,PUT,DELETE,OPTIONS'}],body:response===null?'':Buffer.from(JSON.stringify(response)).toString('base64')});
 }
 socket.onmessage=event=>{const msg=JSON.parse(event.data);if(msg.id){const p=pending.get(msg.id);pending.delete(msg.id);msg.error?p.reject(Error(msg.error.message)):p.resolve(msg.result);}else if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.exception?.description||msg.params.exceptionDetails.text);else if(msg.method==='Fetch.requestPaused'){dbQueue=dbQueue.then(()=>intercept(msg.params)).catch(e=>errors.push(e.message));}};
 const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
 const wait=async expression=>{for(let i=0;i<100;i++){if(await evaluate(expression))return;await sleep(100);}throw Error('Timeout '+expression+' '+await evaluate('document.body.innerText.slice(-1600)')+' '+errors.join(';'));};
 const check=(name,value)=>{assert.ok(value,name);checks.push(name);console.log('BROWSER PASS',name);};
 const click=label=>evaluate(`Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()===${JSON.stringify(label)})?.click()`);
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
 await evaluate(`Array.from(document.querySelector('article').querySelectorAll('button')).find(b=>b.textContent==='Pilih mentor ini').click()`);
 await wait(`!!document.querySelector('dialog[open]')`);
 check('Chosen mentor and interest are carried into the request',await evaluate(`document.querySelector('dialog').textContent.includes('Supply Chain Mentor')&&document.querySelector('dialog input[name=interest]').value==='Supply Chain & Logistics'`));
 await evaluate(`{const f=document.querySelector('dialog form');f.elements.goal.value='Browser supply chain request';f.elements.availability.value='Saturday morning WIB';f.querySelector('input[type=checkbox]').checked=true;f.requestSubmit();}`);
 await wait(`document.body.innerText.includes('Browser supply chain request')&&!document.querySelector('dialog[open]')`);
 check('Mentee request persists with pending status',await evaluate(`document.body.innerText.includes('Menunggu persetujuan')&&!Array.from(document.querySelectorAll('button')).some(b=>b.textContent==='Tinjau pengajuan')`));
 const sessionKey=await evaluate(`Object.keys(localStorage).find(key=>key.startsWith('sb-')&&key.endsWith('-auth-token'))`);
 const originalSession=await evaluate(`localStorage.getItem(${JSON.stringify(sessionKey)})`);
 const switchFixture=async(role,email,serialized)=>{
   const session=serialized||JSON.stringify({access_token:tokenFor(role),refresh_token:'refresh-'+role,token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,user:userFor(role)});
   await evaluate(`localStorage.setItem(${JSON.stringify(sessionKey)},${JSON.stringify(session)});localStorage.setItem('kati_gate_email',${JSON.stringify(email)});localStorage.setItem('kati_gate_ts',String(Date.now()));`);
   await send('Page.reload');await wait(`!!Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Program & mentor')`);
 };
 await switchFixture('outsider','outsider@example.test');await click('Pengajuan mentor');
 await evaluate(`Array.from(document.querySelectorAll('article')).find(a=>a.textContent.includes('Browser supply chain request')).querySelector('button').click()`);
 await wait(`!!document.querySelector('dialog[open]')`);
 await evaluate(`{const f=document.querySelector('dialog form');f.elements.note.value='Mentor accepts requested goals';f.elements.schedule_note.value='Saturday at 09.00 WIB';f.elements.meeting_url.value='https://meet.example.test/browser';f.requestSubmit();}`);
 await wait(`document.body.innerText.includes('Mentor accepts requested goals')&&!document.querySelector('dialog[open]')`);
 check('Selected mentor reviews and accepts mentee in the browser',true);
 await switchFixture('browser1','admin@example.test',originalSession);await click('Pengajuan mentor');
 check('Mentee sees the mentor decision and schedule',await evaluate(`document.body.innerText.includes('Pendampingan aktif')&&document.body.innerText.includes('Saturday at 09.00 WIB')&&!!document.querySelector('a[href="https://meet.example.test/browser"]')`));
 await click('Cari mentor');check('Accepted request replaces duplicate-apply button',await evaluate(`Array.from(document.querySelectorAll('article')).find(a=>a.textContent.includes('Supply Chain Mentor')).textContent.includes('Lihat pendampingan')`));
 await click('Pengajuan mentor');await click('Batalkan pengajuan');await wait(`!!document.querySelector('dialog[open]')`);
 await evaluate(`{const f=document.querySelector('dialog form');f.querySelector('input[type=checkbox]').checked=true;f.requestSubmit();}`);
 await wait(`document.body.innerText.includes('Dibatalkan mentee')&&!document.querySelector('dialog[open]')`);check('Mentee can cancel direct mentoring',true);
 await switchFixture('admin','admin@example.test');await click('Pengelola');await click('Daftarkan mentor');await wait(`!!document.querySelector('select[name=target_user_id]')`);
 await evaluate(`Array.from(document.querySelectorAll('dialog label')).find(label=>label.textContent==='PPIC').querySelector('input').click()`);
 await evaluate(`{const f=document.querySelector('dialog form');f.elements.target_user_id.value=${JSON.stringify(ids.admin)};f.elements.expertise.value='PPIC planning';f.elements.experience.value='Ten years production planning';f.elements.evidence_url.value='https://example.test/admin-mentor';f.elements.availability.value='Sunday afternoon';f.elements.consent.checked=true;f.requestSubmit();}`);
 await wait(`document.body.innerText.includes('PPIC planning')&&!document.querySelector('dialog[open]')`);check('Administrator registers an existing Talent Pool profile as a pending mentor',await evaluate(`document.body.innerText.includes('Didaftarkan oleh pengelola')`));
 await switchFixture('browser1','admin@example.test',originalSession);await click('Cari mentor');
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
