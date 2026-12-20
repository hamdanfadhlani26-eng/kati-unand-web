"use client";

import { useState } from "react";
import Link from "next/link";
import MentorDashboard from "./MentorDashboard";
import { Dialog, ActionForm } from "./Forms";
import { fromWibInput } from "@/lib/mentoring";
import { createMentorDemo, demoDashboard, updateMentorDemo, DEMO_MENTOR } from "@/lib/mentorDemo.mjs";
import { useMentoringDemo } from "@/lib/useMentoringDemo";
import styles from "./Mentoring.module.css";
import { SessionWorkflowContext } from "./SessionWorkflow";
import { scheduleSession, completeSession } from "@/lib/sessionForms";

const notes = label => [{ name: "note", label, type: "textarea", maxLength: 2000 }];
export default function MentorDemo() {
    const { state, saveState } = useMentoringDemo();
    const [modal, setModal] = useState(null);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [busy, setBusy] = useState(false);
    const [revision, setRevision] = useState(0);
    function open(config) { setError(""); setModal(config); }
    async function save(getPayload) {
        if (busy) return;
        setBusy(true); setError("");
        try {
            const payload = await getPayload();
            if (modal.action === "meeting_save") payload.starts_at = fromWibInput(payload.starts_at);
            if (modal.action === "meeting_complete" && payload.task_due_at) payload.task_due_at = fromWibInput(payload.task_due_at);
            const next = modal.action === "reset" ? createMentorDemo() : updateMentorDemo(state, modal.action, modal.id, payload);
            const persisted = saveState(next); setModal(null);
            if (modal.action === "reset") setRevision(value => value + 1);
            setNotice(persisted ? (modal.action === "reset" ? "Skenario demo kembali ke kondisi awal." : "Perubahan demo tersimpan di browser ini.") : "Perubahan berlaku di halaman ini. Browser tidak mengizinkan penyimpanan setelah muat ulang.");
        } catch (err) { setError(err.message); } finally { setBusy(false); }
    }
    function review(request, decision) {
        open({ title: `${decision === "accepted" ? "Terima" : "Tolak"} pengajuan ${request.participant_name}`, action: "request_review", id: request.id, extra: { decision }, description: request.goal, initial: { note: decision === "accepted" ? "Tujuan sesuai dengan bidang pendampingan saya. Mari sepakati pertemuan pertama." : "" }, fields: notes("Catatan untuk mentee"), submitLabel: decision === "accepted" ? "Terima mentee" : "Tolak pengajuan" });
    }
    function schedule(request, meeting) {
        open(scheduleSession(request, meeting, true));
    }
    return <SessionWorkflowContext.Provider value={{ available: true, userId: DEMO_MENTOR.user_id, requests: state?.mentorRequests || [], busy, open }}><div className={styles.page}>
        <header className={styles.header}><p className={styles.eyebrow}>ALUMNOVA · DEMO MENTOR</p><h1>Ruang pendampingan alumni.</h1><p>Kenali mentee, arahkan langkah, dan pantau perkembangannya.</p></header>
        <div className={styles.workspace}>
            <nav className={styles.tabs} aria-label="Sisi demo"><Link href="/talent-pool/mentoring/akun-uji" className={styles.primary}>Akun Uji: pilih expert & ganti peran</Link><Link href="/talent-pool/mentoring/demo-mentee" className={styles.secondary}>Lihat Demo Mentee →</Link></nav>
            <div className={styles.notice}><strong>Akun contoh untuk presentasi.</strong> Semua nama dan kegiatan di halaman ini fiktif. Perubahan demo tersimpan di browser ini dan dapat direset.</div>
            <div className={styles.accountBar}><div><strong>{DEMO_MENTOR.nama} · Mentor Demo</strong><span>{DEMO_MENTOR.email}</span><p className={styles.muted}>{DEMO_MENTOR.expertise}</p></div><div className={styles.actions}><button className={styles.secondary} disabled={!state || busy} onClick={() => open({ title: "Reset skenario demo", action: "reset", fields: [], consent: "Kembalikan data awal demo mentor dan mentee serta hapus perubahan kedua sisi di browser ini.", submitLabel: "Reset demo" })}>Reset demo</button><Link href="/talent-pool/mentoring" className={styles.link}>Ke mentoring utama</Link></div></div>
            <details className={styles.card}><summary>Urutan presentasi singkat</summary><ol><li>Tunjukkan empat KPI dan dua pengajuan baru.</li><li>Buka profil Nadia, lalu terima pengajuannya.</li><li>Klik Nadia pada Mentee saya dan atur pertemuan.</li><li>Buka Salsa, catat sesi yang telah dikonfirmasi, lalu isi tindak lanjut dan tenggat.</li><li>Buka Demo Mentee sebagai Salsa, kirim hasil. Kembali ke mentor untuk meninjau sebelum menyelesaikan pendampingan.</li><li>Gunakan Reset demo untuk mengulang dari awal.</li></ol></details>
            {notice && <p className={styles.success} role="status">{notice}</p>}
            {state ? <MentorDashboard key={revision} data={demoDashboard(state)} mentor={DEMO_MENTOR} userId={DEMO_MENTOR.user_id} busy={busy} onReview={review} onSchedule={schedule}
                onMeetingComplete={meeting => open(completeSession(meeting, true))}
                onMeetingCancel={meeting => open({ title: "Batalkan jadwal sesi", action: "meeting_cancel", id: meeting.id, extra: { schedule_version: meeting.schedule_version || 1 }, fields: [], consent: "Batalkan sesi ini." })}
                onFinish={request => open({ title: "Selesaikan pendampingan", action: "request_complete", id: request.id, fields: notes("Hasil pendampingan dan tindak lanjut"), consent: "Pendampingan selesai. Jadwal yang belum terlaksana akan dibatalkan." })} /> : <p>Menyiapkan akun demo…</p>}
        </div>
        {modal && <Dialog title={modal.title} onClose={() => setModal(null)} busy={busy}><ActionForm config={modal} userId={DEMO_MENTOR.user_id} onSubmit={save} busy={busy} error={error} /></Dialog>}
    </div></SessionWorkflowContext.Provider>;
}
