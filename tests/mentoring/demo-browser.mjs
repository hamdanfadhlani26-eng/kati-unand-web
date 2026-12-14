import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createMentorDemo, demoDashboard, updateMentorDemo } from '../../lib/mentorDemo.mjs';
import { menteeDashboard } from '../../lib/menteeDashboard.mjs';
import { updateMenteeDemo } from '../../lib/menteeDemo.mjs';

const now=Date.parse('2026-12-14T12:00:00Z'),fixture=createMentorDemo(now);
assert.equal(demoDashboard(fixture,now).mentorKpis.sessionsThisMonth,3);
assert.throws(()=>updateMentorDemo(fixture,'meeting_complete','session-next',{note:'Too soon'},now),/mendatang/);
assert.throws(()=>updateMentorDemo(fixture,'meeting_complete','session-practice',{note:''},now),/catatan/);
assert.equal(fixture.mentorMeetings.find(m=>m.id==='session-practice').status,'scheduled');
const held=updateMentorDemo(fixture,'meeting_complete','session-practice',{note:'Done'},now);
assert.equal(demoDashboard(held,now).mentorKpis.sessionsThisMonth,4);
assert.throws(()=>updateMentorDemo(held,'meeting_complete','session-practice',{note:'Again'},now),/sudah selesai/);
console.log('PASS Demo transitions reject future, missing-note, and duplicate completions');
const mentee=menteeDashboard(fixture,'fajar','request-salsa',now);
assert.equal(mentee.selected.participant_id,'fajar');assert.equal(mentee.completedSessions,1);assert.equal(mentee.upcoming.length,1);assert.equal(mentee.history.length,1);
assert.equal(menteeDashboard(fixture,'bima',null,now).selected,undefined);
assert.throws(()=>updateMenteeDemo(fixture,'fajar','request_withdraw','request-salsa'),/tidak dapat/);
assert.throws(()=>updateMenteeDemo(fixture,'fajar','request_complete','request-fajar'),/hanya dapat/);
assert.throws(()=>updateMenteeDemo(fixture,'fajar','mentor_request','demo-mentor',{goal:'Duplicate'}),/sudah memiliki/);
console.log('PASS Mentee data excludes other profiles and cannot approve or complete mentoring');

const cwd=fileURLToPath(new URL('../../',import.meta.url)),work=fs.mkdtempSync(path.join(os.tmpdir(),'alumnova-demo-'));
const base=process.env.DEMO_BASE_URL||'http://127.0.0.1:3024';
const server=process.env.DEMO_BASE_URL?null:spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port','3024'],{cwd,windowsHide:true,stdio:'ignore'});
const browser=spawn(process.env.CHROME_PATH||'C:/Users/Asus/AppData/Local/Google/Chrome/Application/chrome.exe',['--headless=new','--no-sandbox','--disable-gpu','--no-first-run','--remote-debugging-port=9238',`--user-data-dir=${path.join(work,'chrome')}`,'about:blank'],{windowsHide:true,stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let socket;const requests=[],errors=[];
const timer=setTimeout(()=>{socket?.close();browser.kill();server?.kill();process.exit(1);},120000);
async function main(){
 for(let i=0;i<100;i++){try{await fetch(base);break;}catch{await sleep(200);}}
 let targets;for(let i=0;i<80;i++){try{targets=await(await fetch('http://127.0.0.1:9238/json')).json();break;}catch{await sleep(200);}}
 socket=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>socket.addEventListener('open',r,{once:true}));
 let seq=0;const pending=new Map();
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});
 socket.onmessage=event=>{const m=JSON.parse(event.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);else if(m.method==='Fetch.requestPaused'){requests.push(m.params.request.url);send('Fetch.failRequest',{requestId:m.params.requestId,errorReason:'BlockedByClient'}).catch(()=>{});}};
 const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
 const wait=async expression=>{for(let i=0;i<100;i++){if(await evaluate(expression))return;await sleep(100);}throw Error('Timeout '+expression+' '+await evaluate('document.body.innerText.slice(-2000)'));};
 const click=label=>evaluate(`Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()===${JSON.stringify(label)})?.click()`);
 const check=(name,value)=>{assert.ok(value,name);console.log('PASS',name);};
 const kpi=key=>evaluate(`document.querySelector('[data-kpi=${key}] strong').textContent`);
 await send('Page.enable');await send('Runtime.enable');await send('Fetch.enable',{patterns:[{urlPattern:'*supabase.co*'}]});
 await send('Page.addScriptToEvaluateOnNewDocument',{source:"localStorage.setItem('kati_gate_email','existing@example.test');localStorage.setItem('kati_gate_ts',String(Date.now()));"});
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url:base+'/talent-pool/mentoring/demo-mentor'});await wait(`!!document.querySelector('[data-kpi=active] strong')`);
 check('Demo opens directly with four populated KPI cards',await kpi('active')==='2 / 5'&&await kpi('pending')==='2'&&await kpi('sessions')==='3'&&await kpi('completed')==='1');
 check('Clearly labeled demo has no login form',await evaluate(`document.body.innerText.includes('Akun contoh untuk presentasi')&&!document.querySelector('input[type=password]')&&!document.querySelector('input[name=email]')`));
 await click('Lihat profil');await wait(`!!document.querySelector('[aria-label="Detail mentee"]')`);
 check('Demo profile shows chosen mentee goals',await evaluate(`document.querySelector('[aria-label="Detail mentee"]').textContent.includes('Nadia Putri')`));
 await click('Terima');await wait(`!!document.querySelector('dialog[open]')`);await evaluate(`document.querySelector('dialog form').requestSubmit()`);
 await wait(`!document.querySelector('dialog[open]')`);check('Accepting updates pending and active KPI',await kpi('pending')==='1'&&(await kpi('active')).startsWith('3'));
 await click('Atur jadwal');await wait(`!!document.querySelector('dialog input[name=starts_at]')`);
 const future=new Date(Date.now()+86400000+7*3600000).toISOString().slice(0,16);
 await evaluate(`{const f=document.querySelector('dialog form');f.elements.starts_at.value=${JSON.stringify(future)};f.requestSubmit();}`);await wait(`!document.querySelector('dialog[open]')`);
 check('Future meeting is saved and cannot be marked held early',await evaluate(`document.querySelector('[aria-label="Detail mentee"]').textContent.includes('Terjadwal')&&Array.from(document.querySelector('[aria-label="Detail mentee"]').querySelectorAll('button')).find(b=>b.textContent==='Tandai sesi terlaksana').disabled`));
 await click('Tolak');await wait(`!!document.querySelector('dialog[open]')`);await evaluate(`{const f=document.querySelector('dialog form');f.elements.note.value='Jadwal belum cocok, silakan pilih waktu lain.';f.requestSubmit();}`);await wait(`!document.querySelector('dialog[open]')`);check('Rejecting updates pending KPI',await kpi('pending')==='0');
 await click('Salsa Amalia');await wait(`document.querySelector('[aria-label="Detail mentee"]').textContent.includes('Salsa Amalia')`);
 await click('Tandai sesi terlaksana');await wait(`!!document.querySelector('dialog[open]')`);await evaluate(`{const f=document.querySelector('dialog form');f.elements.note.value='Demo browser: analisis stok selesai.';f.requestSubmit();}`);await wait(`!document.querySelector('dialog[open]')`);check('Recording held session updates KPI',await kpi('sessions')==='4');
 await click('Selesaikan pendampingan');await wait(`!!document.querySelector('dialog[open]')`);await evaluate(`{const f=document.querySelector('dialog form');f.elements.note.value='Tujuan tercapai.';f.querySelector('input[type=checkbox]').checked=true;f.requestSubmit();}`);await wait(`!document.querySelector('dialog[open]')`);check('Closing mentoring updates active and completed KPI',(await kpi('active')).startsWith('2')&&await kpi('completed')==='2');
 await send('Page.reload');await wait(`!!document.querySelector('[data-kpi=active] strong')`);check('Demo changes survive reload',await kpi('pending')==='0'&&await kpi('sessions')==='4');
 await click('Reset demo');await wait(`!!document.querySelector('dialog[open]')`);await evaluate(`{const f=document.querySelector('dialog form');f.querySelector('input[type=checkbox]').checked=true;f.requestSubmit();}`);await wait(`!document.querySelector('dialog[open]')`);check('Reset restores original presentation scenario',await kpi('pending')==='2'&&await kpi('sessions')==='3'&&await kpi('completed')==='1');
 if(process.env.DEMO_SCREENSHOT_DIR){const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});fs.writeFileSync(path.join(process.env.DEMO_SCREENSHOT_DIR,'mentor-demo-desktop.png'),Buffer.from(shot.data,'base64'));}
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await sleep(200);check('Mobile demo fits screen',await evaluate(`document.documentElement.scrollWidth<=innerWidth`));
 if(process.env.DEMO_SCREENSHOT_DIR){const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});fs.writeFileSync(path.join(process.env.DEMO_SCREENSHOT_DIR,'mentor-demo-mobile.png'),Buffer.from(shot.data,'base64'));}
 check('Demo preserves existing tracking and does not create an Auth session',await evaluate(`localStorage.getItem('kati_gate_email')==='existing@example.test'&&!Object.keys(localStorage).some(k=>k.startsWith('sb-')&&k.endsWith('-auth-token'))`));
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false});
 const menteePage=async()=>{await send('Page.navigate',{url:base+'/talent-pool/mentoring/demo-mentee'});await wait(`!!document.querySelector('[data-mentee-kpi=sessions] strong')`);};
 const mentorPage=async()=>{await send('Page.navigate',{url:base+'/talent-pool/mentoring/demo-mentor'});await wait(`!!document.querySelector('[data-kpi=active] strong')`);};
 const choose=async id=>{await evaluate(`{const s=document.querySelector('[aria-label="Profil demo mentee"]');s.value=${JSON.stringify(id)};s.dispatchEvent(new Event('change',{bubbles:true}));}`);await wait(`document.querySelector('[aria-label="Profil demo mentee"]').value===${JSON.stringify(id)}&&!!document.querySelector('[data-mentee-kpi=sessions]')`);};
 const menteeKpi=key=>evaluate(`document.querySelector('[data-mentee-kpi=${key}] strong').textContent`);
 await menteePage();
 check('Mentee opens with active mentor, next meeting and own notes',await menteeKpi('mentors')==='1'&&await menteeKpi('sessions')==='1'&&await evaluate(`document.querySelector('[aria-label="Pertemuan berikutnya"]').textContent.includes('Arif Pratama')&&document.body.innerText.includes('Meninjau CV')&&!document.body.innerText.includes('Membahas struktur portofolio')`));
 check('Mentee has no mentor decision or session-edit controls',await evaluate(`!Array.from(document.querySelectorAll('button')).some(b=>['Terima','Tolak','Atur jadwal','Tandai sesi terlaksana','Selesaikan pendampingan'].includes(b.textContent))`));
 if(process.env.DEMO_SCREENSHOT_DIR){const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});fs.writeFileSync(path.join(process.env.DEMO_SCREENSHOT_DIR,'mentee-demo-desktop.png'),Buffer.from(shot.data,'base64'));}
 await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});await sleep(200);check('Mobile mentee dashboard fits screen',await evaluate(`document.documentElement.scrollWidth<=innerWidth`));
 if(process.env.DEMO_SCREENSHOT_DIR){const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});fs.writeFileSync(path.join(process.env.DEMO_SCREENSHOT_DIR,'mentee-demo-mobile.png'),Buffer.from(shot.data,'base64'));}
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false});
 await choose('nadia');check('Pending mentee sees approval status and no sessions',await menteeKpi('status')==='1 menunggu'&&await menteeKpi('sessions')==='0');
 await choose('dinda');check('Completed mentee retains history',await menteeKpi('status')==='Pendampingan selesai'&&await menteeKpi('sessions')==='1');
 await choose('bima');check('New mentee has clear start state',await menteeKpi('status')==='Belum mengajukan');
 await click('Temukan mentor yang cocok');await click('Pilih mentor ini');await wait(`!!document.querySelector('dialog[open]')`);
 await evaluate(`{const f=document.querySelector('dialog form');f.elements.goal.value='Demo Bima: belajar analisis stok';f.elements.availability.value='Sabtu 09.00 WIB';f.querySelector('input[type=checkbox]').checked=true;f.requestSubmit();}`);await wait(`!document.querySelector('dialog[open]')&&!!document.querySelector('[data-mentee-kpi=status] strong')`);
 check('Mentee application persists as pending',await menteeKpi('status')==='1 menunggu');
 await mentorPage();await evaluate(`Array.from(document.querySelectorAll('[aria-label="Pengajuan mentee"] article')).find(a=>a.textContent.includes('Bima Saputra')).querySelector('button').click()`);await wait(`!!document.querySelector('[aria-label="Detail mentee"]')`);
 await evaluate(`Array.from(document.querySelectorAll('[aria-label="Pengajuan mentee"] article')).find(a=>a.textContent.includes('Bima Saputra')).querySelectorAll('button')[1].click()`);await wait(`!!document.querySelector('dialog[open]')`);await evaluate(`document.querySelector('dialog form').requestSubmit()`);await wait(`!document.querySelector('dialog[open]')`);
 for(const stamp of [Date.now()-600000,Date.now()+86400000]){
   await click('Atur jadwal');await wait(`!!document.querySelector('dialog input[name=starts_at]')`);
   await evaluate(`{const f=document.querySelector('dialog form');f.elements.starts_at.value=${JSON.stringify(new Date(stamp+7*3600000).toISOString().slice(0,16))};f.elements.meeting_url.value='https://example.com/meeting-demo';f.requestSubmit();}`);await wait(`!document.querySelector('dialog[open]')`);
 }
 await click('Tandai sesi terlaksana');await wait(`!!document.querySelector('dialog[open]')`);await evaluate(`{const f=document.querySelector('dialog form');f.elements.note.value='Catatan untuk Bima dari mentor';f.requestSubmit();}`);await wait(`!document.querySelector('dialog[open]')`);
 await menteePage();check('Mentor approval, future meeting and notes appear for same mentee',await menteeKpi('status')==='Diterima'&&await menteeKpi('sessions')==='1'&&await evaluate(`document.body.innerText.includes('Catatan untuk Bima dari mentor')&&!!document.querySelector('[aria-label="Pertemuan berikutnya"] a[href="https://example.com/meeting-demo"]')`));
 await send('Page.reload');await wait(`!!document.querySelector('[data-mentee-kpi=sessions] strong')`);check('Mentee persona and shared progress persist after reload',await evaluate(`document.querySelector('[aria-label="Profil demo mentee"]').value==='bima'`)&&await menteeKpi('sessions')==='1');
 await mentorPage();await click('Bima Saputra');await click('Selesaikan pendampingan');await wait(`!!document.querySelector('dialog[open]')`);await evaluate(`{const f=document.querySelector('dialog form');f.elements.note.value='Bima menyelesaikan studi kasus.';f.querySelector('input[type=checkbox]').checked=true;f.requestSubmit();}`);await wait(`!document.querySelector('dialog[open]')`);
 await menteePage();check('Completion removes upcoming meeting but keeps shared notes',await menteeKpi('status')==='Pendampingan selesai'&&await evaluate(`document.body.innerText.includes('Catatan untuk Bima dari mentor')&&!document.querySelector('[aria-label="Pertemuan berikutnya"] a')`));
 await choose('fajar');await click('Pengajuan saya');await click('Batalkan pengajuan');await wait(`!!document.querySelector('dialog[open]')`);await evaluate(`{const f=document.querySelector('dialog form');f.querySelector('input[type=checkbox]').checked=true;f.requestSubmit();}`);await wait(`!document.querySelector('dialog[open]')`);check('Mentee can withdraw and keeps completed notes',await menteeKpi('status')==='Dibatalkan'&&await menteeKpi('sessions')==='1');
 await click('Reset demo');await wait(`!!document.querySelector('dialog[open]')`);await evaluate(`{const f=document.querySelector('dialog form');f.querySelector('input[type=checkbox]').checked=true;f.requestSubmit();}`);await wait(`!document.querySelector('dialog[open]')`);await mentorPage();check('Mentee reset also restores mentor scenario',await kpi('active')==='2 / 5'&&await kpi('pending')==='2');
 check('Entire demo makes zero Supabase requests',requests.length===0);check('No browser exceptions',errors.length===0);
 await Promise.race([send('Browser.close').catch(()=>{}),sleep(1000)]);
}
try{await main();}catch(err){console.error(err);process.exitCode=1;}finally{clearTimeout(timer);socket?.close();browser.kill();server?.kill();}
