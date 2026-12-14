"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import MentorDashboard from "./MentorDashboard";
import { Dialog, ActionForm } from "./Forms";
import { fromWibInput, toWibInput } from "@/lib/mentoring";
import { createMentorDemo, demoDashboard, updateMentorDemo, DEMO_STORAGE_KEY, DEMO_MENTOR } from "@/lib/mentorDemo.mjs";
import styles from "./Mentoring.module.css";

const notes = label => [{ name: "note", label, type: "textarea", maxLength: 2000 }];
export default function MentorDemo() {
    const [state, setState] = useState(null);
    const [modal, setModal] = useState(null);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [busy, setBusy] = useState(false);
    const [revision, setRevision] = useState(0);
    useEffect(() => {
        let saved;
        try { saved = JSON.parse(localStorage.getItem(DEMO_STORAGE_KEY)); } catch {}
        const next = saved?.version === 1 && Array.isArray(saved.mentorRequests) && Array.isArray(saved.mentorMeetings) && Array.isArray(saved.menteeProfiles) ? saved : createMentorDemo();
        try { localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(next)); } catch {}
        // Load the browser's presentation scenario after hydration.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setState(next);
    }, []);
    function open(config) { setError(""); setModal(config); }
    async function save(getPayload) {
        if (busy) return;
        setBusy(true); setError("");
        try {
            const payload = await getPayload();
            if (modal.action === "meeting_save") payload.starts_at = fromWibInput(payload.starts_at);
            const next = modal.action === "reset" ? createMentorDemo() : updateMentorDemo(state, modal.action, modal.id, payload);
            let persisted = true;
            try { localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(next)); } catch { persisted = false; }
            setState(next); setModal(null);
            if (modal.action === "reset") setRevision(value => value + 1);
            setNotice(persisted ? (modal.action === "reset" ? "Skenario demo kembali ke kondisi awal." : "Perubahan demo tersimpan di browser ini.") : "Perubahan berlaku di halaman ini. Browser tidak mengizinkan penyimpanan setelah muat ulang.");
        } catch (err) { setError(err.message); } finally { setBusy(false); }
    }
    function review(request, decision) {
        open({ title: `${decision === "accepted" ? "Terima" : "Tolak"} pengajuan ${request.participant_name}`, action: "request_review", id: request.id, extra: { decision }, description: request.goal, initial: { note: decision === "accepted" ? "Tujuan sesuai dengan bidang pendampingan saya. Mari sepakati pertemuan pertama." : "" }, fields: notes("Catatan untuk mentee"), submitLabel: decision === "accepted" ? "Terima mentee" : "Tolak pengajuan" });
    }
    function schedule(request, meeting) {
        open({ title: meeting ? "Ubah jadwal sesi" : `Atur jadwal: ${request.participant_name}`, action: "meeting_save", id: meeting?.id, extra: { request_id: request.id }, initial: { starts_at: toWibInput(meeting?.starts_at), meeting_url: meeting?.meeting_url || "" }, fields: [{ name: "starts_at", label: "Tanggal dan jam pertemuan (WIB)", type: "datetime-local" }, { name: "meeting_url", label: "Tautan pertemuan (opsional)", type: "url", required: false, maxLength: 2000 }], submitLabel: "Simpan jadwal" });
    }
    return <div className={styles.page}>
        <header className={styles.header}><p className={styles.eyebrow}>ALUMNOVA · DEMO MENTOR</p><h1>Ruang pendampingan alumni.</h1><p>Kenali mentee, arahkan langkah, dan pantau perkembangannya.</p></header>
        <div className={styles.workspace}>
            <div className={styles.notice}><strong>Akun contoh untuk presentasi.</strong> Semua nama dan kegiatan di halaman ini fiktif. Perubahan demo tersimpan di browser ini dan dapat direset.</div>
            <div className={styles.accountBar}><div><strong>{DEMO_MENTOR.nama} · Mentor Demo</strong><span>{DEMO_MENTOR.email}</span><p className={styles.muted}>{DEMO_MENTOR.expertise}</p></div><div className={styles.actions}><button className={styles.secondary} disabled={!state || busy} onClick={() => open({ title: "Reset skenario demo", action: "reset", fields: [], consent: "Kembalikan data contoh dan hapus perubahan demo di browser ini.", submitLabel: "Reset demo" })}>Reset demo</button><Link href="/talent-pool/mentoring" className={styles.link}>Ke mentoring utama</Link></div></div>
            <details className={styles.card}><summary>Urutan presentasi singkat</summary><ol><li>Tunjukkan empat KPI dan dua pengajuan baru.</li><li>Buka profil Nadia, lalu terima pengajuannya.</li><li>Klik Nadia pada Mentee saya dan atur pertemuan.</li><li>Buka Salsa, tandai sesi yang sudah lewat sebagai terlaksana, lalu tulis catatan.</li><li>Selesaikan pendampingan dan lihat KPI berubah.</li><li>Gunakan Reset demo untuk mengulang dari awal.</li></ol></details>
            {notice && <p className={styles.success} role="status">{notice}</p>}
            {state ? <MentorDashboard key={revision} data={demoDashboard(state)} mentor={DEMO_MENTOR} userId={DEMO_MENTOR.user_id} busy={busy} onReview={review} onSchedule={schedule}
                onMeetingComplete={meeting => open({ title: "Catat sesi terlaksana", action: "meeting_complete", id: meeting.id, fields: notes("Hasil pembahasan dan tindak lanjut"), submitLabel: "Simpan catatan sesi" })}
                onMeetingCancel={meeting => open({ title: "Batalkan jadwal sesi", action: "meeting_cancel", id: meeting.id, fields: [], consent: "Batalkan sesi ini." })}
                onFinish={request => open({ title: "Selesaikan pendampingan", action: "request_complete", id: request.id, fields: notes("Hasil pendampingan dan tindak lanjut"), consent: "Pendampingan selesai. Jadwal yang belum terlaksana akan dibatalkan." })} /> : <p>Menyiapkan akun demo…</p>}
        </div>
        {modal && <Dialog title={modal.title} onClose={() => setModal(null)} busy={busy}><ActionForm config={modal} userId={DEMO_MENTOR.user_id} onSubmit={save} busy={busy} error={error} /></Dialog>}
    </div>;
}
