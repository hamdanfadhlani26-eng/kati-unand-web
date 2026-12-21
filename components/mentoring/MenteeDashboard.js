"use client";

import { useEffect, useState } from "react";
import { formatDate, safeLink } from "@/lib/mentoring";
import { menteeDashboard, MENTEE_STATUS } from "@/lib/menteeDashboard.mjs";
import MentorMeetings from "./MentorMeetings";
import styles from "./Mentoring.module.css";
import dashboard from "./MenteeDashboard.module.css";

export default function MenteeDashboard({ data, userId, onFind, onRequests, selectionOpen = true }) {
    const [selectedId, setSelectedId] = useState("");
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(timer); }, []);
    const { requests, selected, mentor, upcoming, history, pending, mentors, completedSessions } = menteeDashboard(data, userId, selectedId, now);
    const name = selected?.mentor_name || "Mentor Alumnova";
    const next = upcoming[0];
    const url = safeLink(next?.meeting_url);
    const legacyUrl = selected?.status === "accepted" ? safeLink(selected.meeting_url) : null;
    const followups = history.filter(meeting => ["open", "revision", "submitted"].includes(meeting.task_status));
    return <>
        <header className={dashboard.intro}><div><span className={styles.eyebrow}>PENDAMPINGAN SAYA</span><h2>Dashboard Mentee</h2><p>Pantau mentor, jadwal, dan langkah pengembangan Anda.</p></div><button className={styles.secondary} onClick={onFind}>{selectionOpen ? "Cari mentor" : "Lihat direktori mentor"}</button></header>
        <div className={dashboard.kpis} aria-label="Ringkasan mentee">
            <div className={dashboard.kpi} data-mentee-kpi="status"><span>Status pengajuan</span><strong>{pending ? `${pending} menunggu` : mentors ? "Diterima" : selected ? MENTEE_STATUS[selected.status] : "Belum mengajukan"}</strong><small>{pending ? "Menunggu keputusan mentor atau pengelola" : mentors ? "Pendampingan Anda sudah aktif" : selectionOpen ? "Pilih mentor yang sesuai minat Anda" : "Pemilihan mentor belum dibuka"}</small></div>
            <div className={dashboard.kpi} data-mentee-kpi="mentors"><span>Mentor pendamping</span><strong>{mentors}</strong><small>Mentor dengan pendampingan aktif</small></div>
            <div className={dashboard.kpi} data-mentee-kpi="sessions"><span>Sesi diikuti</span><strong>{data.dashboardAvailable ? completedSessions : "—"}</strong><small>Sesi yang sudah dicatat terlaksana oleh mentor</small></div>
        </div>
        {requests.length > 1 && <label className={dashboard.selector}>Pendampingan yang ditampilkan<select value={selected.id} onChange={event => setSelectedId(event.target.value)}>{requests.map(r => <option key={r.id} value={r.id}>{r.mentor_name || "Mentor Alumnova"} · {r.interest} · {MENTEE_STATUS[r.status]}</option>)}</select></label>}
        {!selected ? <section className={`${styles.card} ${dashboard.empty}`}><h3>Mulai perjalanan bersama mentor</h3><p>{selectionOpen ? "Pilih mentor berdasarkan minat, ceritakan tujuan Anda, lalu ajukan pendampingan. Setelah diterima, jadwal dan catatan mentor muncul di sini." : "Pemilihan mentor oleh mentee belum dibuka untuk saat ini. Anda dapat melihat profil para expert di direktori."}</p><button className={styles.primary} onClick={onFind}>{selectionOpen ? "Temukan mentor yang cocok" : "Lihat profil expert"}</button></section> : <>
            <div className={dashboard.columns}>
                <section className={styles.card} aria-label="Mentor saya"><div className={styles.sectionHead}><h3>Mentor saya</h3><span className={styles.status} data-status={selected.status}>{MENTEE_STATUS[selected.status]}</span></div>
                    <div className={dashboard.identity}><span className={dashboard.avatar} aria-hidden="true">{name.split(/\s+/).slice(0, 2).map(part => part[0]).join("")}</span><div><h3>{name}</h3><p className={styles.muted}>{mentor?.expertise || selected.interest}</p></div></div>
                    <dl><dt>Tujuan pendampingan</dt><dd>{selected.goal}</dd><dt>Bidang yang dikembangkan</dt><dd>{selected.interest}</dd></dl>
                    {selected.review_note && <blockquote>{selected.review_note}</blockquote>}
                    {selected.expert_id && !selected.mentor_id && selected.status === "pending" && <p className={styles.notice}>Pengajuan sudah diterima pengelola untuk mengonfirmasi kesediaan expert. Persetujuan dan jadwal akan muncul setelah proses ini selesai.</p>}
                    <button className={styles.link} onClick={onRequests}>Lihat detail pengajuan</button>
                </section>
                <section className={styles.card} aria-label="Pertemuan berikutnya"><h3>Pertemuan berikutnya</h3>
                    {next ? <><p>Bersama {name}</p><MentorMeetings meetings={[next]} />{!url && !next.location && <p className={styles.muted}>Tautan pertemuan belum ditambahkan mentor.</p>}{upcoming.length > 1 && <details><summary>{upcoming.length - 1} jadwal lainnya</summary><MentorMeetings meetings={upcoming.slice(1)} /></details>}</>
                        : <p>{selected.status === "pending" ? "Jadwal akan tersedia setelah pengajuan Anda diterima dan mentor mengatur pertemuan." : selected.status === "completed" ? "Pendampingan sudah selesai. Anda tetap dapat membaca riwayat dan catatan sesi." : selected.status === "accepted" ? "Belum ada jadwal pertemuan mendatang. Sepakati waktu bersama mentor Anda." : selectionOpen ? "Belum ada pendampingan aktif. Anda dapat memilih mentor kembali." : "Belum ada pendampingan aktif. Pemilihan mentor belum dibuka."}</p>}
                    {!next && selected.status === "accepted" && selected.schedule_note && <p><strong>Kesepakatan awal:</strong> {selected.schedule_note}</p>}
                    {!next && legacyUrl && <a href={legacyUrl} target="_blank" rel="noopener noreferrer" className={styles.link}>Buka pertemuan yang disepakati</a>}
                    {!data.dashboardAvailable && <p className={styles.muted}>Pencatatan jadwal dan sesi sedang disiapkan.</p>}
                </section>
            </div>
            {data.sessionWorkflowAvailable && selected.status === "accepted" && <section className={styles.card} aria-label="Tindak lanjut saya"><h3>Tindak lanjut saya · {followups.length}</h3>{followups.map(meeting => <div className={styles.session} key={meeting.id}><div><strong>{meeting.task_title}</strong><p>Tenggat {formatDate(meeting.task_due_at)} · {meeting.task_status === "submitted" ? "Menunggu tinjauan" : meeting.task_status === "revision" ? "Perlu perbaikan" : "Perlu dikerjakan"}</p></div><a className={styles.link} href={`#sesi-${meeting.id}`}>Buka tindak lanjut</a></div>)}{!followups.length && <p className={styles.muted}>Belum ada tindak lanjut yang perlu diselesaikan.</p>}</section>}
            {data.sessionWorkflowAvailable && selected.status === "accepted" && (data.mentorMeetings || []).some(m => m.request_id === selected.id && m.status === "scheduled" && Date.parse(m.starts_at) < now) && <section aria-label="Sesi menunggu pencatatan"><h3>Sesi menunggu pencatatan</h3><MentorMeetings meetings={data.mentorMeetings.filter(m => m.request_id === selected.id && m.status === "scheduled" && Date.parse(m.starts_at) < now)} /></section>}
            <section className={dashboard.history} aria-label="Riwayat sesi dan catatan mentor"><h3>Riwayat sesi & catatan mentor</h3><p className={styles.muted}>Baca hasil pembahasan dan tindak lanjut dari mentor Anda.</p>
                {history.map(meeting => <MentorMeetings key={meeting.id} meetings={[meeting]} />)}
                {!history.length && <div className={styles.empty}>{data.dashboardAvailable ? "Belum ada sesi yang dicatat terlaksana. Catatan akan muncul setelah mentor menyimpannya." : "Riwayat sesi akan tersedia setelah pencatatan sesi diaktifkan."}</div>}
            </section>
        </>}
    </>;
}
