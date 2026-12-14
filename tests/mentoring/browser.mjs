import {db,ids} from './security.mjs';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
const cwd=fileURLToPath(new URL('../../',import.meta.url)),work=fs.mkdtempSync(path.join(os.tmpdir(),'alumnova-auth-test-'));
let otpRequests=0;
const fatalTimer=setTimeout(()=>{console.error('Browser test timeout');process.exit(1);},180000);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','3021'],{cwd,windowsHide:true,stdio:['ignore','pipe','pipe']});
let serverLog='';server.stdout.on('data',d=>serverLog+=d);server.stderr.on('data',d=>serverLog+=d);
const browser=spawn(process.env.CHROME_PATH || 'C:/Users/Asus/AppData/Local/Google/Chrome/Application/chrome.exe',['--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--remote-debugging-port=9232',`--user-data-dir=${path.join(work,'production-browser-profile-'+Date.now())}`,'about:blank'],{windowsHide:true,stdio:['ignore','pipe','pipe']});
let browserLog='';browser.stderr.on('data',d=>browserLog+=d);
let socket;const checks=[],errors=[];let dbQueue=Promise.resolve();
function userFor(role){return {id:ids[role],email:role+'@example.test',aud:'authenticated',role:'authenticated',email_confirmed_at:'2026-01-01T00:00:00Z',confirmed_at:'2026-01-01T00:00:00Z',created_at:'2026-01-01T00:00:00Z',app_metadata:{provider:'email',providers:['email']},user_metadata:{},identities:[]};}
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
   else if(url.pathname==='/auth/v1/otp') {otpRequests++;if(payload.email==='blocked@example.test'){status=422;response={code:'email_address_not_authorized',msg:'Email address not authorized'};}else response={};}
   else if(url.pathname==='/auth/v1/verify') {role=payload.email?.split('@')[0];if(!ids[role]||payload.token!=='123456'){status=403;response={code:'otp_expired',msg:'Token has expired or is invalid'};}else response={access_token:tokenFor(role),refresh_token:'refresh-'+role,token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,user:userFor(role)};}
   else if(url.pathname==='/auth/v1/token') {role=payload.email?.split('@')[0]||payload.refresh_token?.replace('refresh-','');if(!ids[role]){status=400;response={msg:'Invalid login credentials'};}else response={access_token:tokenFor(role),refresh_token:'refresh-'+role,token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,user:userFor(role)};}
   else if(url.pathname==='/auth/v1/user')response=userFor(role);
   else if(url.pathname==='/auth/v1/logout'){status=204;response=null;}
   else if(url.pathname==='/auth/v1/signup')throw Error('Password signup must not be used');
   else if(url.pathname.startsWith('/rest/v1/')) {
    await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[role?ids[role]:'']);await db.exec('set role '+(role?'authenticated':'anon'));
    if(url.pathname.endsWith('/rpc/mentoring_state'))response=(await db.query('select mentoring_state() as result')).rows[0].result;
    else if(url.pathname.endsWith('/rpc/mentoring_action'))response=(await db.query('select mentoring_action($1,$2,$3::jsonb) as result',[payload.p_action,payload.p_id,JSON.stringify(payload.p_data)])).rows[0].result;
    else if(url.pathname.endsWith('/talent_directory'))response=(await db.query('select * from talent_directory')).rows;
    else if(url.pathname.endsWith('/email_gate_log'))response=[];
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
 const setEmail=address=>evaluate(`{const input=document.querySelector('input[name=email]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(address)});input.dispatchEvent(new Event('input',{bubbles:true}));}`);
 const requestCode=async role=>{await wait(`!!document.querySelector('input[name=email]')`);await setEmail(role+'@example.test');await click('Lanjut dengan email');await wait(`!!document.querySelector('input[name=token]')`);};
 const verifyCode=async code=>{await evaluate(`document.querySelector('input[name=token]').value=${JSON.stringify(code)};document.querySelector('input[name=token]').form.requestSubmit()`);};
 const login=async role=>{await requestCode(role);await verifyCode('123456');await wait(`!!Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Program & mentor')`);};
 await send('Runtime.enable');await send('Page.enable');await send('Fetch.enable',{patterns:[{urlPattern:'*supabase.co*'}]});
 await send('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('kati_gate_email','admin@example.test');localStorage.setItem('kati_gate_ts',String(Date.now()));localStorage.setItem('kati_gate_gform_verified','true');`});
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url:'http://127.0.0.1:3021/talent-pool'});
 await wait(`!!document.querySelector('input[name=email]')`);
 check('Legacy email/form flags cannot unlock an account',await evaluate(`document.body.innerText.includes('Masuk ke Alumnova')&&!document.body.innerText.includes('Temukan talenta. Bangun peluang.')`));
 check('Initial login has no password or separate registration',await evaluate(`!document.querySelector('input[type=password]')&&!document.body.innerText.includes('Buat akun')`));
 check('Desktop login fits screen',await evaluate(`document.documentElement.scrollWidth<=innerWidth`));
 await requestCode('participant');
 check('Resend is disabled during cooldown',await evaluate(`Array.from(document.querySelectorAll('button')).find(b=>b.textContent.startsWith('Kirim ulang dalam')).disabled`));
 await verifyCode('000000');
 await wait(`document.body.innerText.includes('Kode atau tautan sudah kedaluwarsa')`);
 check('Invalid code cannot unlock directory',await evaluate(`!!document.querySelector('input[name=token]')&&!document.body.innerText.includes('Temukan talenta. Bangun peluang.')`));
 await verifyCode('123456');
 await wait(`document.body.innerText.includes('Temukan talenta. Bangun peluang.')`);
 check('Verified email unlocks Talent Pool',true);
 await send('Page.navigate',{url:'http://127.0.0.1:3021/talent-pool/mentoring'});
 await wait(`!!Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Program & mentor')`);
 check('Talent Pool session opens mentoring without a second login',otpRequests===1);
 check('Participant cannot see manager controls',await evaluate(`!Array.from(document.querySelectorAll('button')).some(b=>b.textContent==='Pengelola')`));
 await click('Profil saya');await wait(`!!document.querySelector('input[name=nama]')`);check('Existing talent profile loads through Supabase RPC',await evaluate(`document.querySelector('input[name=nama]').value==='Participant'`));
 await evaluate(`document.querySelector('input[name=nama]').value='Participant Updated';document.querySelector('input[name=nama]').form.requestSubmit()`);await wait(`document.body.innerText.includes('Perubahan berhasil disimpan.')`);
 check('Profile persists to shared database',await evaluate(`document.body.innerText.includes('Participant Updated')`));
 await click('Rencana saya');await click('Tambah langkah');await wait(`!!document.querySelector('dialog[open]')`);await evaluate(`document.querySelector('dialog input[name=title]').value='Complete analysis portfolio';document.querySelector('dialog form').requestSubmit()`);await wait(`document.body.innerText.includes('Complete analysis portfolio')`);check('Development tasks persist through RPC',true);
 await click('Proyek & webinar');await wait(`document.body.innerText.includes('Ringkasan') && document.body.innerText.includes('Process improvement')`);check('Project, versions and appreciation loaded from database',await evaluate(`document.body.innerText.includes('Unduh ringkasan penyelesaian')&&document.body.innerText.includes('Brief & tujuan')`));
 await click('Portofolio');await click('Tambah bukti');await wait(`!!document.querySelector('dialog[open]')`);await evaluate(`document.querySelector('dialog input[name=title]').value='New shared evidence';document.querySelector('dialog input[name=skill]').value='Analysis';document.querySelector('dialog textarea[name=description]').value='Measured process improvement';document.querySelector('dialog input[type=checkbox]').checked=true;document.querySelector('dialog form').requestSubmit()`);await wait(`document.body.innerText.includes('New shared evidence')`);check('Private portfolio created in database',true);
 await send('Page.reload');await wait(`!!Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Program & mentor')`);await click('Portofolio');check('Data survives reload without demo storage',await evaluate(`document.body.innerText.includes('New shared evidence')&&!localStorage.getItem('alumnova-talent-mentoring-demo-v1')`));
 await click('Keluar');await login('admin');check('Verified manager sees authorized management tab',await evaluate(`Array.from(document.querySelectorAll('button')).some(b=>b.textContent==='Pengelola')`));await click('Pengelola');check('Manager sees participant evidence across accounts',await evaluate(`document.body.innerText.includes('New shared evidence')`));
 await click('Keluar');await login('mentor');await click('Program & mentor');check('Approved mentor can create programs',await evaluate(`document.body.innerText.includes('Buat program')`));
 await click('Buat program');await wait(`!!document.querySelector('dialog[open]')`);
 await evaluate(`{const f=document.querySelector('dialog form');for(const [k,v] of Object.entries({title:'New browser program',audience:'Early career',skill:'Analytics',deadline:'2036-01-01T19:00',problem:'Analyze process',scope:'Synthetic data only',deliverable:'Report',rubric:'Quality and clarity',session_date_0:'2036-01-10T19:00',session_date_1:'2036-01-20T19:00',session_date_2:'2036-02-10T19:00',session_url_0:'https://meet.example.test/a',session_url_1:'https://meet.example.test/b',session_url_2:'https://meet.example.test/c'}))f.elements[k].value=v;f.querySelector('input[type=checkbox]').checked=true;f.requestSubmit();}`);
 await wait(`document.body.innerText.includes('New browser program')&&!document.querySelector('dialog[open]')`);check('Mentor creates program with private webinar schedule',true);
 await click('Keluar');await login('admin');await click('Pengelola');check('New program appears in administrator review queue',await evaluate(`document.body.innerText.includes('New browser program')`));
 const desktop=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(work,'mentoring-production-desktop.png'),Buffer.from(desktop.data,'base64'));
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await click('Ringkasan');await sleep(150);check('Mobile workspace has no horizontal overflow',await evaluate(`document.documentElement.scrollWidth<=window.innerWidth`));
 await click('Profil saya');check('Mobile profile form fits screen',await evaluate(`document.documentElement.scrollWidth<=window.innerWidth`));
 const mobile=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(work,'mentoring-production-mobile.png'),Buffer.from(mobile.data,'base64'));
 await send('Page.navigate',{url:'http://127.0.0.1:3021/talent-pool'});await wait(`document.body.innerText.includes('Entry Level (4)')`);await evaluate(`Array.from(document.querySelectorAll('button')).find(b=>b.textContent.startsWith('Entry Level')).click()`);await wait(`document.body.innerText.includes('Participant Updated')`);check('Public Talent Pool directory uses shared consented profiles',await evaluate(`document.body.innerText.includes('Participant Updated')`));

 await send('Page.navigate',{url:'http://127.0.0.1:3021/talent-pool/edit'});
 await wait(`!!document.querySelector('input[name=nama]')`);
 check('Profile editor reuses the same session',true);
 await click('Keluar');await wait(`!!document.querySelector('input[name=email]')`);
 check('Logout closes mentoring account',await evaluate(`!document.querySelector('input[name=nama]')`));
 await send('Page.navigate',{url:'http://127.0.0.1:3021/talent-pool'});
 await wait(`!!document.querySelector('input[name=email]')`);
 check('Logout also closes Talent Pool despite legacy email flags',true);
 check('Mobile login has no horizontal overflow',await evaluate(`document.documentElement.scrollWidth<=innerWidth`));
 const loginImage=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(work,'passwordless-login-mobile.png'),Buffer.from(loginImage.data,'base64'));
 await setEmail('blocked@example.test');await click('Lanjut dengan email');
 await wait(`document.body.innerText.includes('Layanan email belum dapat mengirim')`);
 check('Email-provider rejection remains on login with actionable error',await evaluate(`!!document.querySelector('input[name=email]')&&!document.querySelector('input[name=token]')`));
 for(const route of ['/job-post','/profil-alumni','/talent-pool/mentoring']) {
   await send('Page.navigate',{url:'http://127.0.0.1:3021'+route});
   await wait(`!!document.querySelector('input[name=email]')`);
   check('Shared passwordless entry on '+route,await evaluate(`!document.querySelector('input[type=password]')&&document.body.innerText.includes('Masuk ke Alumnova')`));
 }
 check('No browser JavaScript exceptions',errors.length===0);
 console.log('Browser artifacts:',work);
 fs.writeFileSync(path.join(work,'mentoring-production-browser-results.json'),JSON.stringify({checks,errors},null,2));
 await Promise.race([send('Browser.close').catch(()=>{}), sleep(1000)]);
}
try{await main();}catch(e){console.error(e);process.exitCode=1;}finally{clearTimeout(fatalTimer);socket?.close();browser.kill();server.kill();await db.close();}
