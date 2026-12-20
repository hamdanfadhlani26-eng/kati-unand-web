"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import MenteeDashboard from "./MenteeDashboard";
import MentorRequests from "./MentorRequests";
import { Dialog, ActionForm } from "./Forms";
import { useMentoringDemo } from "@/lib/useMentoringDemo";
import { createMentorDemo, DEMO_MENTOR } from "@/lib/mentorDemo.mjs";
import { demoMentees, updateMenteeDemo } from "@/lib/menteeDemo.mjs";
import styles from "./Mentoring.module.css";
import { SessionWorkflowContext } from "./SessionWorkflow";

const PROFILE_KEY = "alumnova-demo-mentee-profile";
export default function MenteeDemo() {
    const { state, saveState } = useMentoringDemo();
    const [userId, setUserId] = useState("fajar");
    const [view, setView] = useState("dashboard");
    const [modal, setModal] = useState(null);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        try { const saved = localStorage.getItem(PROFILE_KEY); if (["fajar","salsa","nadia","rizky","dinda","bima"].includes(saved)) {
            // Restore the chosen presentation persona after hydration.
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setUserId(saved);
        } } catch {}
    }, []);
    if (!state) return <div className={styles.page}><header className={styles.header}><h1>Menyiapkan demo mentee…</h1></header></div>;
    const profiles = demoMentees(state);
    const profile = profiles.find(p => p.user_id === userId);
    const requests = state.mentorRequests.filter(r => r.participant_id === userId).map(r => ({ ...r, created_at: r.created_at || new Date(state.createdAt).toISOString() }));
    const requestIds = new Set(requests.map(r => r.id));
    const data = { mentorRequests: requests, mentorMeetings: state.mentorMeetings.filter(m => requestIds.has(m.request_id)), mentors: [DEMO_MENTOR], dashboardAvailable: true, matchingAvailable: true, sessionWorkflowAvailable: true };
    const existing = requests.find(r => ["pending", "accepted"].includes(r.status));
    const slots = DEMO_MENTOR.capacity - state.mentorRequests.filter(r => r.status === "accepted").length;
    function open(config) { setError(""); setModal(config); }
    async function save(getPayload) {
        if (busy) return;
        setBusy(true); setError("");
        try {
            const payload = await getPayload();
            const next = modal.action === "reset" ? createMentorDemo() : updateMenteeDemo(state, userId, modal.action, modal.id, payload);
            const persisted = saveState(next); setModal(null); setView("dashboard");
            setNotice(persisted ? (modal.action === "reset" ? "Skenario mentor dan mentee kembali ke kondisi awal." : modal.action === "mentor_request" ? "Pengajuan demo tersimpan. Buka sisi mentor untuk meninjaunya." : "Perubahan demo tersimpan dan dapat dilihat oleh mentor.") : "Perubahan berlaku di halaman ini; penyimpanan browser tidak tersedia.");
        } catch (err) { setError(err.message); } finally { setBusy(false); }
    }
    function apply() {
        open({ title: `Ajukan pendampingan ke ${DEMO_MENTOR.nama}`, action: "mentor_request", id: DEMO_MENTOR.user_id, initial: { interest: profile.bidang_minat?.[0] || "" }, fields: [{ name: "interest", label: "Bidang atau minat", maxLength: 150 }, { name: "goal", label: "Tujuan pendampingan", type: "textarea", maxLength: 2000 }, { name: "availability", label: "Waktu yang tersedia (WIB)", type: "textarea", maxLength: 500 }], consent: "Saya bersedia mengikuti kesepakatan pendampingan.", submitLabel: "Kirim pengajuan" });
    }
    return <SessionWorkflowContext.Provider value={{ available: true, userId, requests, busy, open }}><div className={styles.page}>
        <header className={styles.header}><p className={styles.eyebrow}>ALUMNOVA · DEMO MENTEE</p><h1>Langkah karier, bersama mentor.</h1><p>Temukan pendamping, siapkan pertemuan, dan lanjutkan perkembanganmu.</p></header>
        <div className={styles.workspace}>
            <nav className={styles.tabs} aria-label="Sisi demo"><Link href="/talent-pool/mentoring/akun-uji" className={styles.primary}>Akun Uji: pilih expert & ganti peran</Link><Link href="/talent-pool/mentoring/demo-mentor" className={styles.secondary}>Lihat Demo Mentor →</Link></nav>
            <div className={styles.notice}><strong>Akun contoh untuk presentasi.</strong> Semua data fiktif. Demo mentee dan mentor berbagi perubahan di browser ini.</div>
            <div className={styles.accountBar}><div><strong>{profile.nama} · Mentee Demo</strong><span>{userId}.demo@example.com</span></div><div className={styles.actions}><button className={styles.secondary} onClick={() => open({ title: "Reset kedua sisi demo", action: "reset", fields: [], consent: "Hapus perubahan dan kembalikan data awal demo mentor serta mentee di browser ini.", submitLabel: "Reset demo" })}>Reset demo</button><Link className={styles.link} href="/talent-pool/mentoring">Ke mentoring utama</Link></div></div>
            <label className={styles.search}>Profil untuk presentasi<select aria-label="Profil demo mentee" value={userId} onChange={event => { const value = event.target.value; setUserId(value); setView("dashboard"); setNotice(""); try { localStorage.setItem(PROFILE_KEY, value); } catch {} }}>{profiles.map(p => <option key={p.user_id} value={p.user_id}>{p.nama}{p.user_id === "bima" ? " · Coba pengajuan dari awal" : ""}</option>)}</select></label>
            <details className={styles.card}><summary>Urutan presentasi singkat</summary><p>Fajar memperlihatkan pendampingan aktif dan jadwal. Nadia memperlihatkan pengajuan menunggu, Dinda riwayat selesai, dan Bima dapat mengajukan dari awal. Untuk meninjau pengajuan, buka Demo Mentor lalu kembali ke sini pada browser yang sama.</p></details>
            <nav className={styles.tabs} aria-label="Ruang mentee demo">{[["dashboard", "Dashboard Mentee"], ["mentors", "Cari mentor"], ["requests", "Pengajuan saya"]].map(([key,label]) => <button key={key} aria-current={view === key ? "page" : undefined} onClick={() => setView(key)}>{label}</button>)}</nav>
            {notice && <p className={styles.success} role="status">{notice}</p>}
            {view === "dashboard" && <MenteeDashboard key={userId} data={data} userId={userId} onFind={() => setView("mentors")} onRequests={() => setView("requests")} />}
            {view === "mentors" && <section className={styles.card}><span className={styles.eyebrow}>MENTOR DEMO · {slots} SLOT TERSEDIA</span><h2>{DEMO_MENTOR.nama}</h2><p>{DEMO_MENTOR.expertise}</p><p>Contoh mentor dengan pengalaman perencanaan produksi, pengelolaan persediaan, dan persiapan karier alumni.</p><p className={styles.notice}>Bidang pendampingan: Supply Chain & Logistics, PPIC, dan pengembangan karier.</p><p>Ketersediaan: Sabtu pagi atau hari kerja setelah pukul 19.00 WIB.</p>{existing ? <button className={styles.secondary} onClick={() => setView("dashboard")}>Lihat pendampingan saya</button> : <button className={styles.primary} disabled={slots <= 0} onClick={apply}>Pilih mentor ini</button>}</section>}
            {view === "requests" && <MentorRequests data={data} userId={userId} busy={busy} onFind={() => setView("mentors")} onWithdraw={request => open({ title: "Batalkan pengajuan mentor", action: "request_withdraw", id: request.id, fields: [], consent: "Batalkan pengajuan atau pendampingan ini." })} />}
        </div>
        {modal && <Dialog title={modal.title} onClose={() => setModal(null)} busy={busy}><ActionForm config={modal} userId={userId} busy={busy} error={error} onSubmit={save} /></Dialog>}
    </div></SessionWorkflowContext.Provider>;
}
