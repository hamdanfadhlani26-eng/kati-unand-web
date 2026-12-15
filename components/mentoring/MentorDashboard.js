"use client";

import { useEffect, useRef, useState } from "react";
import { formatDate, safeLink } from "@/lib/mentoring";
import MentorMeetings from "./MentorMeetings";
import styles from "./Mentoring.module.css";
import dashboard from "./MentorDashboard.module.css";

export default function MentorDashboard({ data, mentor, userId, busy, onReview, onSchedule, onMeetingComplete, onMeetingCancel, onFinish }) {
    const [selectedId, setSelectedId] = useState(null);
    const [status, setStatus] = useState("accepted");
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(timer); }, []);
    const detail = useRef(null);
    const requests = (data.mentorRequests || []).filter(request => request.mentor_id === userId);
    const pending = requests.filter(request => request.status === "pending");
    const accepted = requests.filter(request => request.status === "accepted");
    const completed = requests.filter(request => request.status === "completed");
    const mentees = requests.filter(request => status ? request.status === status : ["accepted", "completed"].includes(request.status));
    const selected = requests.find(request => request.id === selectedId);
    const profile = (data.menteeProfiles || []).find(profile => profile.user_id === selected?.participant_id);
    const meetings = data.mentorMeetings || [];
    const selectedMeetings = meetings.filter(meeting => meeting.request_id === selectedId);
    const activeIds = new Set(accepted.map(request => request.id));
    const waitingReview = meetings.filter(meeting => activeIds.has(meeting.request_id) && meeting.task_status === "submitted");
    const nextSessions = meetings.filter(meeting => activeIds.has(meeting.request_id) && meeting.status === "scheduled" && Date.parse(meeting.starts_at) >= now).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at)).slice(0, 3);
    const outstanding = selectedMeetings.some(meeting => ["open", "submitted", "revision"].includes(meeting.task_status));
    const occupied = data.mentorAvailability?.find(item => item.mentor_id === userId)?.occupied;
    useEffect(() => { if (selectedId) { detail.current?.scrollIntoView({ behavior: "smooth", block: "start" }); detail.current?.focus({ preventScroll: true }); } }, [selectedId]);
    function nextMeeting(request) {
        return meetings.filter(meeting => meeting.request_id === request.id && meeting.status === "scheduled" && Date.parse(meeting.starts_at) >= now).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))[0];
    }
    return <>
        <header className={dashboard.intro}><div><span className={styles.eyebrow}>PENDAMPINGAN LANGSUNG</span><h2>Dashboard Mentor</h2><p>Pantau pengajuan, atur pertemuan, dan catat perkembangan mentee Anda.</p></div><span className={styles.status} data-status="approved">Mentor aktif</span></header>
        <div className={dashboard.kpis} aria-label="KPI mentor">
            <div className={dashboard.kpi} data-kpi="active"><span>Mentee aktif</span><strong>{accepted.length}<small style={{ display: "inline", fontSize: 16 }}> / {mentor.capacity}</small></strong><small>{occupied > accepted.length ? `${occupied - accepted.length} slot lainnya digunakan program` : "Dari kuota pendampingan Anda"}</small></div>
            <div className={dashboard.kpi} data-kpi="pending"><span>Pengajuan baru</span><strong>{pending.length}</strong><small>Menunggu respons Anda</small></div>
            <div className={dashboard.kpi} data-kpi="sessions"><span>Sesi bulan ini</span><strong>{data.dashboardAvailable ? data.mentorKpis?.sessionsThisMonth ?? 0 : "—"}</strong><small>Sesi yang ditandai terlaksana · WIB</small></div>
            <div className={dashboard.kpi} data-kpi="completed"><span>Pendampingan selesai</span><strong>{completed.length}</strong><small>Total pendampingan langsung</small></div>
        </div>
        {!data.dashboardAvailable && <p className={styles.notice}>Pencatatan jadwal dan sesi sedang disiapkan. Pengajuan dan pendampingan Anda tetap dapat dilihat.</p>}
        {data.sessionWorkflowAvailable && <div className={styles.grid}>
            <section className={styles.card} aria-label="Sesi terdekat mentor"><h3>Sesi berikutnya</h3>{nextSessions.map(meeting => <div className={styles.session} key={meeting.id}><div><strong>{meeting.topic || "Sesi mentoring"}</strong><p>{requests.find(r => r.id === meeting.request_id)?.participant_name} · {formatDate(meeting.starts_at)}</p><p>{meeting.response_status === "confirmed" ? "Mentee bersedia hadir" : meeting.response_status === "change_requested" ? "Mentee meminta perubahan jadwal" : "Menunggu konfirmasi mentee"}</p></div><button className={styles.link} onClick={() => setSelectedId(meeting.request_id)}>Lihat sesi</button></div>)}{!nextSessions.length && <p className={styles.muted}>Belum ada sesi mendatang.</p>}</section>
            <section className={styles.card} aria-label="Hasil menunggu tinjauan"><h3>Menunggu tinjauan · {waitingReview.length}</h3>{waitingReview.map(meeting => <div className={styles.session} key={meeting.id}><div><strong>{meeting.task_title}</strong><p>{requests.find(r => r.id === meeting.request_id)?.participant_name}</p></div><button className={styles.link} onClick={() => setSelectedId(meeting.request_id)}>Buka hasil</button></div>)}{!waitingReview.length && <p className={styles.muted}>Tidak ada hasil mentee yang menunggu tinjauan.</p>}</section>
        </div>}
        <section className={styles.card} aria-label="Pengajuan mentee"><div className={dashboard.sectionTitle}><h3>Pengajuan mentee</h3><span className={styles.status}>{pending.length} pengajuan</span></div>
            {pending.map(request => <article className={dashboard.request} key={request.id}><div className={dashboard.requestInfo}><h3>{request.participant_name || "Mentee"}</h3><span className={styles.eyebrow}>{request.interest}</span><p>{request.goal}</p></div><div className={styles.actions} style={{ marginTop: 0 }}>
                <button className={styles.link} onClick={() => setSelectedId(request.id)}>Lihat profil</button><button className={styles.primary} disabled={busy} onClick={() => onReview(request, "accepted")}>Terima</button><button className={styles.secondary} disabled={busy} onClick={() => onReview(request, "rejected")}>Tolak</button>
            </div></article>)}
            {!pending.length && <p className={dashboard.empty}>Tidak ada pengajuan yang menunggu respons.</p>}
        </section>
        <section className={styles.card} aria-label="Mentee saya"><div className={dashboard.sectionTitle}><h3>Mentee saya</h3><select className={dashboard.filter} aria-label="Status mentee" value={status} onChange={event => setStatus(event.target.value)}><option value="accepted">Aktif</option><option value="completed">Selesai</option><option value="">Semua mentee</option></select></div>
            <div className={dashboard.tableWrap}><table className={dashboard.table}><thead><tr><th>Mentee</th><th>Tujuan</th><th>Pertemuan berikutnya</th><th>Status</th></tr></thead><tbody>{mentees.map(request => {
                const next = nextMeeting(request);
                return <tr key={request.id}><td><button className={dashboard.name} onClick={() => setSelectedId(request.id)}>{request.participant_name || "Mentee"}</button></td><td className={dashboard.goal} data-label="Tujuan">{request.goal}</td><td data-label="Pertemuan berikutnya">{next ? formatDate(next.starts_at) : request.status === "completed" ? "—" : "Belum dijadwalkan"}</td><td data-label="Status"><span className={styles.status} data-status={request.status}>{request.status === "accepted" ? "Aktif" : "Selesai"}</span></td></tr>;
            })}</tbody></table></div>{!mentees.length && <p className={dashboard.empty}>Belum ada mentee dengan status ini.</p>}
        </section>
        {selected && <section ref={detail} tabIndex={-1} className={`${styles.card} ${dashboard.details}`} aria-label="Detail mentee">
            <div className={dashboard.sectionTitle}><h3>{selected.participant_name || "Mentee"}</h3><button className={styles.link} onClick={() => setSelectedId(null)}>Tutup detail</button></div>
            <dl><dt>Tujuan pendampingan</dt><dd>{selected.goal}</dd><dt>Bidang minat</dt><dd>{selected.interest}</dd><dt>Waktu yang tersedia</dt><dd>{selected.availability}</dd>
                {profile && <><dt>Profil Talent Pool</dt><dd>{[profile.career_stage, profile.angkatan ? `Angkatan ${profile.angkatan}` : "", profile.target_role].filter(Boolean).join(" · ")}{profile.deskripsi_diri && <p>{profile.deskripsi_diri}</p>}</dd><dt>Minat pada profil</dt><dd>{Array.isArray(profile.bidang_minat) && profile.bidang_minat.length ? profile.bidang_minat.join(", ") : "Belum diisi"}</dd>{profile.portfolio && <><dt>Portofolio</dt><dd>{profile.portfolio}</dd></>}</>}
            </dl>
            {profile && <div className={styles.actions}>{[[profile.linkedin_url, "Lihat LinkedIn"], [profile.cv_url, "Lihat CV"]].filter(([url]) => safeLink(url)).map(([url, label]) => <a key={label} href={safeLink(url)} target="_blank" rel="noopener noreferrer" className={styles.link}>{label}</a>)}</div>}
            {selected.review_note && <p className={styles.notice}>{selected.review_note}</p>}
            {selected.schedule_note && <p className={styles.muted}>Kesepakatan awal: {selected.schedule_note}</p>}
            <div className={dashboard.sectionTitle} style={{ marginTop: 24 }}><h3>Jadwal & catatan sesi</h3>{selected.status === "accepted" && <button className={styles.primary} disabled={busy || !data.dashboardAvailable} onClick={() => onSchedule(selected)}>Atur jadwal</button>}</div>
            <MentorMeetings meetings={selectedMeetings} manage={selected.status === "accepted" && data.dashboardAvailable} busy={busy} onEdit={meeting => onSchedule(selected, meeting)} onComplete={onMeetingComplete} onCancel={onMeetingCancel} />
            {selected.status === "accepted" && <><div className={styles.actions}><button className={styles.secondary} disabled={busy || outstanding} onClick={() => onFinish(selected)}>Selesaikan pendampingan</button></div>{outstanding && <p className={styles.muted}>Selesaikan tinjauan seluruh tindak lanjut sebelum menutup pendampingan.</p>}</>}
        </section>}
    </>;
}
