"use client";

import { useState } from "react";
import { formatDate, safeLink } from "@/lib/mentoring";
import MentorMeetings from "./MentorMeetings";
import styles from "./Mentoring.module.css";

const labels = { pending: "Menunggu persetujuan", accepted: "Pendampingan aktif", rejected: "Belum diterima", withdrawn: "Dibatalkan mentee", completed: "Pendampingan selesai" };

export default function MentorRequests({ data, userId, busy, onReview, onWithdraw, onComplete, onFind, onManage, onSchedule, onMeetingComplete, onMeetingCancel, selectionOpen = true }) {
    const [status, setStatus] = useState("");
    const requests = (data.mentorRequests || []).filter(item => !status || item.status === status);
    return <>
        <div className={styles.sectionHead}><div><h2>Pengajuan mentor</h2><p className={styles.muted}>Pantau pengajuan Anda dan pengajuan mentee yang menjadi tanggung jawab Anda.</p></div><button className={styles.secondary} onClick={onFind}>{selectionOpen ? "Cari mentor" : "Lihat direktori mentor"}</button></div>
        <label className={styles.search}>Status pengajuan<select value={status} onChange={event => setStatus(event.target.value)}><option value="">Semua status</option>{Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        {requests.map(request => {
            const mine = request.participant_id === userId;
            const canReview = data.isAdmin || request.mentor_id === userId;
            const meeting = safeLink(request.meeting_url);
            return <article className={styles.card} key={request.id}>
                <div className={styles.sectionHead}><h3>{mine ? `Mentor: ${request.mentor_name || "Mentor Alumnova"}` : `Mentee: ${request.participant_name || "Alumni"}`}</h3><span className={styles.status} data-status={request.status}>{labels[request.status]}</span></div>
                <p className={styles.muted}>Mentee: {request.participant_name || "Alumni"} · Mentor: {request.mentor_name || "Mentor Alumnova"}</p>
                {!request.mentor_id && request.status === "pending" && <p className={styles.notice}>Menunggu pengelola mengonfirmasi kesediaan expert dan menghubungkan akun mentor. {data.isAdmin && <button className={styles.link} onClick={onManage}>Hubungkan akun expert</button>}</p>}
                <div className={styles.facts}><span>{request.interest}</span><span>Diajukan {formatDate(request.created_at)}</span></div>
                <dl><dt>Tujuan pendampingan</dt><dd>{request.goal}</dd><dt>Waktu yang tersedia bagi mentee</dt><dd>{request.availability}</dd></dl>
                {request.review_note && <blockquote>{request.review_note}</blockquote>}
                {request.schedule_note && <p><strong>Kesepakatan jadwal:</strong> {request.schedule_note}</p>}
                {meeting && request.status === "accepted" && <a href={meeting} target="_blank" rel="noopener noreferrer" className={styles.link}>Buka pertemuan</a>}
                {data.dashboardAvailable && (data.mentorMeetings || []).some(item => item.request_id === request.id) && <details><summary>Jadwal & catatan sesi</summary><MentorMeetings meetings={data.mentorMeetings.filter(item => item.request_id === request.id)} manage={!!onSchedule && canReview && request.status === "accepted"} busy={busy} onEdit={item => onSchedule(request, item)} onComplete={onMeetingComplete} onCancel={onMeetingCancel} /></details>}
                <div className={styles.actions}>
                    {canReview && request.status === "accepted" && data.dashboardAvailable && onSchedule && <button className={styles.primary} disabled={busy} onClick={() => onSchedule(request)}>Buat jadwal sesi</button>}
                    {canReview && request.status === "pending" && <button className={styles.primary} disabled={busy} onClick={() => onReview(request)}>Tinjau pengajuan</button>}
                    {canReview && request.status === "accepted" && <button className={styles.secondary} disabled={busy} onClick={() => onComplete(request)}>Tandai selesai</button>}
                    {mine && ["pending", "accepted"].includes(request.status) && <button className={styles.link} disabled={busy} onClick={() => onWithdraw(request)}>Batalkan pengajuan</button>}
                </div>
            </article>;
        })}
        {!requests.length && <div className={styles.empty}>{data.matchingAvailable ? selectionOpen ? "Belum ada pengajuan dengan status ini. Mulai dengan memilih mentor yang sesuai minat Anda." : "Belum ada pengajuan dengan status ini. Pemilihan mentor oleh mentee belum dibuka untuk saat ini." : "Pengajuan langsung sedang disiapkan."}</div>}
    </>;
}
