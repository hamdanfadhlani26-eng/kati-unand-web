"use client";

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { PRACTICE_KEY, EXPERT_COLUMNS, newPractice, readPractice, practiceAction, practiceData, practiceStep, publicPracticeExpert } from '@/lib/mentoringPractice.mjs';
import { DEMO_MENTOR } from '@/lib/mentorDemo.mjs';
import { NEW_DEMO_MENTEE } from '@/lib/menteeDemo.mjs';
import { safeLink, fromWibInput, toWibInput } from '@/lib/mentoring';
import { scheduleSession, completeSession } from '@/lib/sessionForms';
import { Dialog, ActionForm } from './Forms';
import { SessionWorkflowContext } from './SessionWorkflow';
import MentorDashboard from './MentorDashboard';
import MenteeDashboard from './MenteeDashboard';
import MentorRequests from './MentorRequests';
import styles from './Mentoring.module.css';
import layout from './MentoringPractice.module.css';

const notes = label => [{ name: 'note', label, type: 'textarea', maxLength: 2000 }];
export default function MentoringPractice() {
    const [state, setState] = useState(null);
    const [role, setRole] = useState('mentee');
    const [view, setView] = useState('dashboard');
    const [catalog, setCatalog] = useState([]);
    const [catalogError, setCatalogError] = useState('');
    const [loading, setLoading] = useState(true);
    const [attempt, setAttempt] = useState(0);
    const [query, setQuery] = useState('');
    const [modal, setModal] = useState(null);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [busy, setBusy] = useState(false);
    const [storageWarning, setStorageWarning] = useState('');
    useEffect(() => {
        let initial;
        try { initial = readPractice(localStorage.getItem(PRACTICE_KEY)); } catch { /* Session-only fallback below. */ }
        // Restore the isolated practice room after hydration, without touching login storage.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setState(initial || newPractice());
        function changed(event) { if (event.key === PRACTICE_KEY || event.key === null) { let next; try { next = readPractice(localStorage.getItem(PRACTICE_KEY)); } catch {} setState(next || newPractice()); setModal(null); setNotice('Ruang latihan diperbarui dari tab lain.'); } }
        window.addEventListener('storage', changed); return () => window.removeEventListener('storage', changed);
    }, []);
    useEffect(() => {
        const controller = new AbortController(); let active = true;
        async function load() {
            setLoading(true); setCatalogError('');
            try {
                const params = new URLSearchParams({ select: EXPERT_COLUMNS, order: 'nama.asc' });
                // Public catalog only: never use the signed-in user's token or a mentoring RPC.
                const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
                const response = await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL + '/rest/v1/alumni_profiles?' + params, { headers: { apikey: key, Authorization: 'Bearer ' + key }, signal: controller.signal });
                if (!response.ok) throw Error('Direktori expert belum dapat dimuat. Periksa koneksi lalu coba lagi.');
                const rows = await response.json();
                if (!Array.isArray(rows)) throw Error('Data direktori belum tersedia.');
                if (active) setCatalog(rows.map(publicPracticeExpert));
            } catch (err) { if (active) setCatalogError(err.message); }
            finally { if (active) setLoading(false); }
        }
        load(); return () => { active = false; controller.abort(); };
    }, [attempt]);
    function persist(next) {
        try { localStorage.setItem(PRACTICE_KEY, JSON.stringify(next)); setStorageWarning(''); }
        catch { setStorageWarning('Browser tidak mengizinkan penyimpanan. Latihan tetap berjalan, tetapi akan hilang saat halaman ditutup atau dimuat ulang.'); }
        setState(next);
    }
    function open(config) { setError(''); setModal({ ...config, revision: state.revision, createdAt: state.createdAt }); }
    function choose(expert) {
        if (state.mentorRequests.length) { open({ action: 'reset', expert, title: 'Ganti expert dan ulangi latihan?', fields: [], consent: 'Hapus pengajuan, jadwal, dan catatan latihan ini untuk mencoba expert lain.', submitLabel: 'Ganti & ulangi latihan' }); return; }
        const next = newPractice(expert); persist(next); setRole('mentee'); setView('dashboard'); setNotice('Expert dipilih. Ajukan pendampingan sebagai mentee untuk memulai.');
    }
    function apply() {
        open({ title: 'Ajukan latihan: ' + state.expert.nama, action: 'mentor_request', id: DEMO_MENTOR.user_id,
            description: 'Pengajuan ini hanya latihan. Expert tidak menerima pesan atau pengajuan sungguhan.',
            initial: { interest: 'Pengembangan karier', goal: 'Saya ingin memperbaiki CV dan menyiapkan langkah karier.', availability: 'Sabtu pagi, WIB' },
            fields: [{ name: 'interest', label: 'Bidang atau minat', maxLength: 150 }, { name: 'goal', label: 'Tujuan pendampingan', type: 'textarea', maxLength: 2000 }, { name: 'availability', label: 'Waktu yang tersedia (WIB)', type: 'textarea', maxLength: 500 }], consent: 'Kirim pengajuan latihan sebagai Bima Saputra.', submitLabel: 'Kirim pengajuan latihan' });
    }
    function review(request, decision) { open({ action: 'request_review', id: request.id, title: decision === 'accepted' ? 'Terima pengajuan Bima' : 'Tolak pengajuan Bima', extra: { decision }, fields: notes('Catatan untuk mentee'), initial: { note: decision === 'accepted' ? 'Tujuan pendampingan sesuai. Mari sepakati sesi pertama.' : '' }, submitLabel: decision === 'accepted' ? 'Terima mentee' : 'Tolak pengajuan' }); }
    function schedule(request, meeting) {
        const config = scheduleSession(request, meeting, true);
        if (!meeting) Object.assign(config.initial, { topic: 'Latihan review CV dan rencana karier', starts_at: toWibInput(new Date(Date.now() - 60000).toISOString()), location: 'Ruang latihan Alumnova' });
        config.description += ' Untuk mencoba sampai pencatatan sesi tanpa menunggu, jadwal baru diisi satu menit sebelumnya. Anda bebas mengubahnya.';
        open(config);
    }
    function complete(meeting) { const config = completeSession(meeting, true); config.initial = { note: 'Membahas CV dan memilih pengalaman yang paling relevan.', task_title: 'Perbaiki tiga poin pengalaman di CV dengan hasil yang terukur.', task_due_at: toWibInput(new Date(Date.now() + 86400000).toISOString()) }; open(config); }
    async function save(getPayload) {
        if (busy) return; setBusy(true); setError('');
        try {
            const payload = await getPayload();
            let latest; if (!storageWarning) { try { latest = readPractice(localStorage.getItem(PRACTICE_KEY)); } catch {} }
            if (latest && (latest.revision !== modal.revision || latest.createdAt !== modal.createdAt)) throw Error('Latihan berubah di tab lain. Tutup formulir dan muat ulang sebelum melanjutkan.');
            if (modal.action === 'meeting_save') payload.starts_at = fromWibInput(payload.starts_at);
            if (modal.action === 'meeting_complete') payload.task_due_at = fromWibInput(payload.task_due_at);
            const next = modal.action === 'reset' ? newPractice(modal.expert || null) : practiceAction(state, role, modal.action, modal.id, payload);
            persist(next); setModal(null); setView('dashboard');
            if (modal.action === 'reset') setRole('mentee');
            setNotice(modal.action === 'reset' ? 'Latihan diulang. Akun pribadi dan data utama tetap utuh.' : 'Tindakan latihan tersimpan. Ikuti petunjuk langkah berikutnya di atas.');
        } catch (err) { setError(err.message); } finally { setBusy(false); }
    }
    if (!state) return <div className={styles.page}><div className={styles.workspace}><p>Menyiapkan akun uji…</p></div></div>;
    const data = practiceData(state), step = practiceStep(state), actor = role === 'mentor' ? DEMO_MENTOR.user_id : NEW_DEMO_MENTEE.user_id;
    const activeRequest = state.mentorRequests.some(r => ['pending', 'accepted'].includes(r.status));
    const switchRole = next => { setRole(next); setView('dashboard'); setNotice(''); };
    const showCatalog = () => { setRole('mentee'); setView('catalog'); };
    const matches = catalog.filter(expert => [expert.nama, expert.jabatan, expert.industri, expert.tempat_kerja, expert.deskripsi].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
    return <SessionWorkflowContext.Provider value={{ available: true, userId: actor, requests: state.mentorRequests, busy, open }}><div className={styles.page}>
        <header className={styles.header}><p className={styles.eyebrow}>ALUMNOVA · AKUN UJI</p><h1>Coba dua sisi, dalam satu halaman.</h1><p>Pilih expert, ajukan pendampingan, lalu berganti peran untuk menjalankan seluruh alurnya.</p></header>
        <main className={styles.workspace}>
            <p className={styles.notice}><strong>Latihan tanpa login.</strong> Profil expert berasal dari direktori Alumnova. Anda memainkan respons mentor sebagai simulasi; expert tidak menerima pengajuan ini. Seluruh pengajuan dan catatan latihan hanya tersimpan di browser ini.</p>
            <section className={layout.switcher} aria-label="Ganti peran akun uji">
                <strong>{role === 'mentee' ? 'Anda sebagai Mentee · Bima Saputra (akun uji)' : 'Anda sebagai Mentor Uji'}</strong>
                {state.expert && <p className={layout.hint}>Expert pilihan latihan: <strong>{state.expert.nama}</strong></p>}
                <div className={layout.roles}><button className={role === 'mentee' ? styles.primary : styles.secondary} aria-pressed={role === 'mentee'} onClick={() => switchRole('mentee')}>Sebagai Mentee</button><button className={role === 'mentor' ? styles.primary : styles.secondary} aria-pressed={role === 'mentor'} onClick={() => switchRole('mentor')}>Sebagai Mentor</button></div>
                <ol className={layout.steps} aria-label="Tahap latihan">{['Pilih & ajukan', 'Persetujuan', 'Jadwal', 'Konfirmasi & sesi', 'Tindak lanjut', 'Selesai'].map((label, i) => <li key={label} aria-current={step.step === i + 1 ? 'step' : undefined}>{i + 1}. {label}</li>)}</ol>
                <p className={layout.hint} role="status">{step.text} {step.role !== role && <button className={styles.link} onClick={() => switchRole(step.role)}>Lanjut sebagai {step.role === 'mentor' ? 'Mentor' : 'Mentee'} →</button>}</p>
            </section>
            {notice && <p className={styles.success} role="status">{notice}</p>}{storageWarning && <p className={styles.notice} role="alert">{storageWarning}</p>}
            <div className={styles.actions} style={{ marginBottom: 20 }}><button className={styles.secondary} onClick={showCatalog}>Pilih / ganti expert</button><button className={styles.link} onClick={() => open({ action: 'reset', title: 'Ulangi latihan dari awal?', fields: [], consent: 'Hapus pilihan expert dan seluruh pengajuan, jadwal, serta catatan di ruang latihan ini.', submitLabel: 'Ya, ulangi latihan' })}>Ulangi latihan</button><Link className={styles.link} href="/talent-pool/mentoring">Ke mentoring utama</Link></div>
            {(!state.expert || view === 'catalog') ? <section className={layout.catalog} aria-label="Direktori expert untuk latihan">
                <h2>Pilih dari Profile Expert/Mentor</h2><p className={styles.muted}>Pilih profil yang ingin Anda gunakan untuk mencoba alur. Ketersediaan dan persetujuan mentor sungguhan tidak diuji di halaman ini.</p>
                <label className={styles.search}>Cari expert<input value={query} onChange={event => setQuery(event.target.value)} placeholder="Nama, jabatan, atau bidang…" /></label>
                {loading ? <p role="status">Memuat direktori expert Alumnova…</p> : catalogError ? <div className={styles.error} role="alert">{catalogError}<button className={styles.secondary} onClick={() => setAttempt(value => value + 1)}>Coba lagi</button></div> : <><p className={styles.muted}>{matches.length} expert ditemukan</p><div className={styles.grid}>{matches.map(expert => <article className={styles.card} key={expert.id}>
                    <span className={styles.eyebrow}>PROFILE EXPERT/MENTOR</span><div className={layout.expertHeading}>{safeLink(expert.foto_url) && <Image src={safeLink(expert.foto_url)} alt="" width={60} height={60} unoptimized />}<h3>{expert.nama}</h3></div>
                    <p><strong>{expert.jabatan}</strong></p><p className={styles.muted}>{[expert.tempat_kerja, expert.kota].filter(Boolean).join(' · ')}</p><p>{expert.deskripsi?.slice(0, 260)}</p>
                    <button className={styles.primary} onClick={() => choose(expert)}>Pilih untuk latihan</button>
                </article>)}</div>{!matches.length && <p className={styles.empty}>{catalog.length ? 'Tidak ada expert yang cocok. Coba pencarian lain.' : 'Direktori expert masih kosong. Coba lagi setelah profil tersedia.'}</p>}</>}
            </section> : role === 'mentor' ? <MentorDashboard key={state.createdAt} data={data} mentor={data.mentor} userId={actor} busy={busy} onReview={review} onSchedule={schedule} onMeetingComplete={complete} onMeetingCancel={meeting => open({ action: 'meeting_cancel', id: meeting.id, extra: { schedule_version: meeting.schedule_version }, title: 'Batalkan sesi latihan?', fields: [], consent: 'Batalkan jadwal sesi ini.' })} onFinish={request => open({ action: 'request_complete', id: request.id, title: 'Selesaikan pendampingan latihan', fields: notes('Hasil pendampingan'), initial: { note: 'Tujuan pendampingan tercapai dan seluruh tindak lanjut selesai.' }, consent: 'Selesaikan pendampingan latihan ini.' })} /> : <>
                {!activeRequest && <section className={styles.card}><h2>Expert pilihan: {state.expert.nama}</h2><p>Anda mengajukan sebagai Bima Saputra, mentee uji.</p><button className={styles.primary} onClick={apply}>Ajukan pendampingan latihan</button></section>}
                {view === 'requests' ? <MentorRequests data={data} userId={actor} busy={busy} onFind={showCatalog} onWithdraw={request => open({ action: 'request_withdraw', id: request.id, title: 'Batalkan pengajuan latihan?', fields: [], consent: 'Batalkan pengajuan ini.' })} /> : <MenteeDashboard data={data} userId={actor} onFind={showCatalog} onRequests={() => setView('requests')} />}
            </>}
        </main>
        {modal && <Dialog title={modal.title} onClose={() => setModal(null)} busy={busy}><ActionForm config={modal} userId={actor} onSubmit={save} busy={busy} error={error} /></Dialog>}
    </div></SessionWorkflowContext.Provider>;
}
