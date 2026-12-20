import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
const cwd = fileURLToPath(new URL('../../', import.meta.url));
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'alumnova-practice-'));
const base = process.env.PRACTICE_BASE_URL || 'http://127.0.0.1:3026';
const server = process.env.PRACTICE_BASE_URL ? null : spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', '3026'], { cwd, windowsHide: true, stdio: 'ignore' });
const browser = spawn(process.env.CHROME_PATH || 'C:/Users/Asus/AppData/Local/Google/Chrome/Application/chrome.exe', ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--remote-debugging-port=9240', '--user-data-dir=' + path.join(work, 'chrome'), 'about:blank'], { windowsHide: true, stdio: 'ignore' });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let socket, failedCatalog = true;
const errors = [], blocked = [], checks = [], catalogRequests = [];
const timer = setTimeout(() => { socket?.close(); browser.kill(); server?.kill(); process.exit(1); }, 120000);
async function main() {
    for (let i = 0; i < 100; i++) { try { await fetch(base); break; } catch { await sleep(200); } }
    let targets; for (let i = 0; i < 80; i++) { try { targets = await (await fetch('http://127.0.0.1:9240/json')).json(); break; } catch { await sleep(200); } }
    socket = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(resolve => socket.addEventListener('open', resolve, { once: true }));
    let seq = 0; const pending = new Map();
    const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++seq; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
    async function intercept(params) {
        const url = new URL(params.request.url), method = params.request.method;
        let status = 200, body = {};
        if (method === 'OPTIONS') body = {};
        else if (method === 'GET' && url.pathname === '/rest/v1/alumni_profiles') {
            catalogRequests.push(url.searchParams.get('select'));
            if (failedCatalog) { status = 503; body = { message: 'Synthetic catalog outage' }; }
            else body = [{ id: 'expert-one', nama: 'Expert Andalas One', jabatan: 'Supply Chain Expert', tempat_kerja: 'Perusahaan Satu', deskripsi: 'Pengalaman perencanaan produksi', industri: 'Manufacturing', kota: 'Padang' }, { id: 'expert-two', nama: 'Expert Andalas Two', jabatan: 'Business Mentor', tempat_kerja: 'Perusahaan Dua', deskripsi: 'Pengembangan bisnis alumni', industri: 'Consulting', kota: 'Jakarta' }];
        } else { blocked.push(method + ' ' + url.pathname); status = 403; body = { message: 'Production mutation blocked by test' }; }
        await send('Fetch.fulfillRequest', { requestId: params.requestId, responseCode: status, responseHeaders: [{ name: 'content-type', value: 'application/json' }, { name: 'access-control-allow-origin', value: new URL(base).origin }, { name: 'access-control-allow-headers', value: 'authorization,apikey,content-type' }, { name: 'access-control-allow-methods', value: 'GET,OPTIONS' }], body: Buffer.from(JSON.stringify(body)).toString('base64') });
    }
    socket.onmessage = event => { const m = JSON.parse(event.data); if (m.id) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(Error(m.error.message)) : p.resolve(m.result); } else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); else if (m.method === 'Fetch.requestPaused') intercept(m.params).catch(error => errors.push(error.message)); };
    const evaluate = async expression => { const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text); return result.result.value; };
    const wait = async expression => { for (let i = 0; i < 100; i++) { if (await evaluate('!!document.body && (' + expression + ')')) return; await sleep(100); } throw Error('Timeout ' + expression + '\n' + await evaluate('document.body?.innerText.slice(-1800)')); };
    const click = label => evaluate(`Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()===${JSON.stringify(label)})?.click()`);
    const check = (name, value) => { assert.ok(value, name); checks.push(name); console.log('PRACTICE BROWSER PASS', name); };
    const submit = async (values = {}) => { await wait(`!!document.querySelector('dialog[open]')`); await evaluate(`{const f=document.querySelector('dialog form');for(const [k,v]of Object.entries(${JSON.stringify(values)}))f.elements[k].value=v;const consent=f.querySelector('input[type=checkbox]');if(consent)consent.checked=true;f.requestSubmit();}`); await wait(`!document.querySelector('dialog[open]')`); };
    const wib = stamp => new Date(stamp + 7 * 3600000).toISOString().slice(0, 16);
    const choose = async name => { await evaluate(`Array.from(document.querySelectorAll('article')).find(a=>a.textContent.includes(${JSON.stringify(name)})).querySelector('button').click()`); };
    const screen = async name => { if (process.env.PRACTICE_SCREENSHOT_DIR) { fs.mkdirSync(process.env.PRACTICE_SCREENSHOT_DIR, { recursive: true }); const shot = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(process.env.PRACTICE_SCREENSHOT_DIR, name + '.png'), Buffer.from(shot.data, 'base64')); } };
    await send('Page.enable'); await send('Runtime.enable'); await send('Fetch.enable', { patterns: [{ urlPattern: '*supabase.co*' }] });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: "localStorage.setItem('kati_gate_email','personal@example.test');localStorage.setItem('kati_gate_ts',String(Date.now()));localStorage.setItem('alumnova-mentor-demo-v1','keep-old-demo');" });
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: base + '/talent-pool/mentoring/akun-uji' });
    await wait(`document.body.innerText.includes('Direktori expert belum dapat dimuat')`);
    check('Catalog failure is explicit and does not invent expert profiles', await evaluate(`document.querySelectorAll('article').length===0`));
    failedCatalog = false; await click('Coba lagi'); await wait(`document.body.innerText.includes('Expert Andalas Two')`);
    check('Public catalog offers multiple experts without an account gate', await evaluate(`document.querySelectorAll('article').length===2&&!document.querySelector('input[name=email]')`));
    await screen('practice-directory-desktop');
    await choose('Expert Andalas Two'); await click('Ajukan pendampingan latihan'); await submit();
    check('Selected catalog expert receives only a local pending request', await evaluate(`document.body.innerText.includes('Expert Andalas Two')&&document.querySelector('[data-mentee-kpi=status] strong').textContent==='1 menunggu'`));
    await click('Sebagai Mentor'); await wait(`!!document.querySelector('[data-kpi=pending]')`);
    check('One-page role switch shows the same request without login', await evaluate(`document.querySelector('[data-kpi=pending] strong').textContent==='1'&&document.body.innerText.includes('Bima Saputra')`));
    await click('Terima'); await submit(); await click('Bima Saputra'); await click('Atur jadwal');
    await submit({ starts_at: wib(Date.now() + 86400000), topic: 'Review CV latihan' });
    await click('Sebagai Mentee'); await click('Minta ubah jadwal'); await submit({ note: 'Mohon jadwal latihan dimajukan' });
    await click('Sebagai Mentor'); await click('Bima Saputra');
    check('Schedule change request reaches mentor in the same room', await evaluate(`document.body.innerText.includes('Mohon jadwal latihan dimajukan')`));
    await click('Ubah jadwal'); await submit({ starts_at: wib(Date.now() - 600000) });
    await click('Sebagai Mentee'); await click('Konfirmasi hadir'); await submit();
    await click('Sebagai Mentor'); await click('Bima Saputra'); await click('Tandai sesi terlaksana'); await submit();
    check('Held session creates a task and blocks premature completion', await evaluate(`Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Selesaikan pendampingan').disabled`));
    await click('Sebagai Mentee'); await click('Kirim progres & hasil'); await submit({ note: 'Hasil CV pertama', result_url: 'https://example.test/draft-one' });
    await click('Sebagai Mentor'); await click('Buka hasil'); await click('Tinjau hasil mentee'); await submit({ decision: 'revision', note: 'Tambahkan angka pencapaian' });
    await click('Sebagai Mentee'); await click('Kirim perbaikan'); await submit({ note: 'Hasil CV diperbaiki', result_url: 'https://example.test/draft-two' });
    await click('Sebagai Mentor'); await click('Buka hasil'); await click('Tinjau hasil mentee'); await submit({ note: 'Hasil diterima' });
    await click('Selesaikan pendampingan'); await submit(); await click('Sebagai Mentee');
    check('Full lifecycle ends with retained session notes and four history entries', await evaluate(`document.querySelector('[data-mentee-kpi=status] strong').textContent==='Pendampingan selesai'&&document.body.innerText.includes('Riwayat pengiriman & tinjauan (4)')`));
    await send('Page.reload'); await wait(`document.body.innerText.includes('Riwayat pengiriman & tinjauan (4)')`);
    check('Expert choice and both sides of the history survive reload', await evaluate(`document.body.innerText.includes('Expert Andalas Two')&&document.body.innerText.includes('Hasil diterima')`));
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    check('Role switch and workflow fit mobile screen', await evaluate(`document.documentElement.scrollWidth<=innerWidth`)); await screen('practice-mobile');
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false });
    await click('Pilih / ganti expert'); await choose('Expert Andalas One'); await wait(`!!document.querySelector('dialog[open]')`);
    await evaluate(`document.querySelector('button[aria-label="Tutup dialog"]').click()`);
    check('Switching expert requires confirmation and cancellation preserves history', await evaluate(`JSON.parse(localStorage.getItem('alumnova-mentoring-practice-v1')).expert.id==='expert-two'`));
    await choose('Expert Andalas One'); await submit();
    check('Confirmed expert change starts a clean room with the chosen profile', await evaluate(`document.body.innerText.includes('Expert Andalas One')&&document.querySelector('[data-mentee-kpi=status] strong').textContent==='Belum mengajukan'`));
    await click('Ajukan pendampingan latihan'); await submit(); await click('Sebagai Mentor'); await click('Tolak'); await submit({ note: 'Bidang belum sesuai' });
    await click('Sebagai Mentee'); check('Mentee sees rejection and can apply again', await evaluate(`document.body.innerText.includes('Bidang belum sesuai')&&document.querySelector('[data-mentee-kpi=status] strong').textContent==='Belum diterima'`));
    await click('Ulangi latihan'); await submit(); await wait(`document.body.innerText.includes('2 expert ditemukan')`);
    check('Reset clears only the practice room and preserves personal tracking and old demo', await evaluate(`localStorage.getItem('kati_gate_email')==='personal@example.test'&&localStorage.getItem('alumnova-mentor-demo-v1')==='keep-old-demo'&&JSON.parse(localStorage.getItem('alumnova-mentoring-practice-v1')).mentorRequests.length===0&&!Object.keys(localStorage).some(k=>k.startsWith('sb-')&&k.endsWith('-auth-token'))`));
    await evaluate(`{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='alumnova-mentoring-practice-v1')throw Error('Synthetic quota exceeded');return original.call(this,k,v);};}`);
    await choose('Expert Andalas One');await click('Ajukan pendampingan latihan');await submit();await click('Sebagai Mentor');await click('Terima');await submit();
    check('Unavailable storage shows a warning and still permits both roles within the page',await evaluate(`document.body.innerText.includes('Browser tidak mengizinkan penyimpanan')&&document.querySelector('[data-kpi=active] strong').textContent==='1 / 5'&&JSON.parse(localStorage.getItem('alumnova-mentoring-practice-v1')).mentorRequests.length===0`));
    check('All Supabase calls are public catalog reads; no signup, RPC, write or message', blocked.length === 0 && catalogRequests.length > 0 && catalogRequests.every(select => !/email|pin|no_hp|\*/.test(select)));
    check('No browser exceptions', errors.length === 0);
    fs.writeFileSync(path.join(work, 'practice-browser-results.json'), JSON.stringify({ checks, errors, blocked }, null, 2)); console.log('Practice test artifacts:', work);
    await Promise.race([send('Browser.close').catch(() => {}), sleep(1000)]);
}
try { await main(); } catch (err) { console.error(err); process.exitCode = 1; } finally { clearTimeout(timer); socket?.close(); browser.kill(); server?.kill(); }
