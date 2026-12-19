"use client";

import { useEffect, useState } from "react";
import { formatDate, safeLink } from "@/lib/mentoring";
import styles from "./Mentoring.module.css";
import SessionWorkflow, { useSessionWorkflow } from "./SessionWorkflow";
import CalendarActions from "./CalendarActions";

export default function MentorMeetings({ meetings, manage = false, busy, onEdit, onComplete, onCancel }) {
    const workflow = useSessionWorkflow();
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(timer); }, []);
    const sorted = [...meetings].sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
    return <div>{sorted.map(meeting => {
        const url = safeLink(meeting.meeting_url);
        const scheduled = meeting.status === "scheduled";
        return <section id={`sesi-${meeting.id}`} key={meeting.id} className={styles.card} style={{ padding: 18, marginBottom: 12, scrollMarginTop: 90 }}>
            {meeting.topic && <h4>{meeting.topic}</h4>}
            <div className={styles.sectionHead}><strong>{formatDate(meeting.starts_at)}</strong><span className={styles.status} data-status={meeting.status}>{scheduled ? "Terjadwal" : meeting.status === "completed" ? "Terlaksana" : "Dibatalkan"}</span></div>
            {meeting.topic && <p className={styles.muted}>{meeting.duration_minutes} menit{meeting.location ? ` · ${meeting.location}` : ""}</p>}
            {url && meeting.status !== "cancelled" && <a href={url} target="_blank" rel="noopener noreferrer" className={styles.link}>Buka pertemuan</a>}
            {meeting.note && <p style={{ whiteSpace: "pre-wrap" }}><strong>Catatan sesi:</strong> {meeting.note}</p>}
            {scheduled && <CalendarActions meeting={meeting} />}
            <SessionWorkflow meeting={meeting} now={now} />
            {manage && scheduled && <div className={styles.actions}>
                <button className={styles.primary} disabled={busy || Date.parse(meeting.starts_at) > now || (workflow?.available && meeting.response_status !== "confirmed")} onClick={() => onComplete(meeting)} title={Date.parse(meeting.starts_at) > now ? "Dapat ditandai setelah waktu sesi tiba" : workflow?.available && meeting.response_status !== "confirmed" ? "Menunggu konfirmasi hadir dari mentee" : undefined}>Tandai sesi terlaksana</button>
                <button className={styles.secondary} disabled={busy} onClick={() => onEdit(meeting)}>Ubah jadwal</button>
                <button className={styles.link} disabled={busy} onClick={() => onCancel(meeting)}>Batalkan sesi</button>
            </div>}
        </section>;
    })}{!sorted.length && <p className={styles.muted}>Belum ada jadwal atau catatan sesi.</p>}</div>;
}
