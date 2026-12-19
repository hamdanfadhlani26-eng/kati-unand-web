"use client";
import { createContext, useContext } from "react";
import { formatDate, safeLink } from "@/lib/mentoring";
import { sessionActionForm } from "@/lib/sessionForms";
import styles from "./Mentoring.module.css";
import CalendarActions from "./CalendarActions";
export const SessionWorkflowContext = createContext(null);
export function useSessionWorkflow() { return useContext(SessionWorkflowContext); }
const labels = { open: "Perlu dikerjakan", submitted: "Menunggu tinjauan mentor", revision: "Perlu perbaikan", completed: "Selesai" };
export default function SessionWorkflow({ meeting, now }) {
    const context = useSessionWorkflow();
    if (!context?.available) return null;
    const request = context.requests.find(r => r.id === meeting.request_id);
    if (!request) return null;
    const mentee = context.userId === request.participant_id;
    const mentor = context.userId === request.mentor_id || context.isAdmin;
    const active = request.status === "accepted";
    const act = (action, decision) => context.open(sessionActionForm(action, meeting, decision));
    const result = safeLink(meeting.result_url);
    const overdue = ["open", "revision"].includes(meeting.task_status) && Date.parse(meeting.task_due_at) < now;
    return <>
        {meeting.status === "scheduled" && <div>
            <p className={styles.muted}>Konfirmasi mentee: <strong>{meeting.response_status === "confirmed" ? "Bersedia hadir" : meeting.response_status === "change_requested" ? "Meminta perubahan jadwal" : "Menunggu konfirmasi"}</strong></p>
            {meeting.response_note && <blockquote>{meeting.response_note}</blockquote>}
            {active && mentee && <div className={styles.actions}>
                {meeting.response_status !== "confirmed" && <button className={styles.primary} disabled={context.busy} onClick={() => act("meeting_respond", "confirmed")}>Konfirmasi hadir</button>}
                <button className={styles.secondary} disabled={context.busy} onClick={() => act("meeting_respond", "change_requested")}>Minta ubah jadwal</button>
            </div>}
        </div>}
        {meeting.task_status && meeting.task_status !== "none" && <div className={styles.followup} aria-label="Tindak lanjut sesi">
            <div className={styles.sectionHead}><h4>Tindak lanjut</h4><span className={styles.status} data-status={meeting.task_status}>{labels[meeting.task_status]}</span></div>
            <p><strong>{meeting.task_title}</strong></p><p className={styles.muted}>Tenggat: {formatDate(meeting.task_due_at)}{overdue && active ? " · Lewat tenggat" : ""}</p>
            {active && mentee && <CalendarActions meeting={meeting} kind="task" />}
            {meeting.progress_note && <p><strong>Progres & kendala mentee:</strong> {meeting.progress_note}</p>}
            {result && <a className={styles.link} href={result} target="_blank" rel="noopener noreferrer">Lihat hasil mentee</a>}
            {meeting.review_note && <blockquote><strong>Masukan mentor:</strong> {meeting.review_note}</blockquote>}
            {active && mentee && ["open", "revision"].includes(meeting.task_status) && <div className={styles.actions}><button className={styles.primary} disabled={context.busy} onClick={() => act("followup_submit")}>{meeting.task_status === "revision" ? "Kirim perbaikan" : "Kirim progres & hasil"}</button></div>}
            {active && mentor && meeting.task_status === "submitted" && <div className={styles.actions}><button className={styles.primary} disabled={context.busy} onClick={() => act("followup_review")}>Tinjau hasil mentee</button></div>}
            {!active && meeting.task_status !== "completed" && <p className={styles.muted}>Pendampingan ditutup. Riwayat tindak lanjut tetap dapat dibaca.</p>}
            {meeting.submission_history?.length > 0 && <details><summary>Riwayat pengiriman & tinjauan ({meeting.submission_history.length})</summary>{meeting.submission_history.map((entry, index) => <div className={styles.submission} key={index}><strong>{entry.type === "submission" ? "Hasil mentee" : "Tinjauan mentor"} · {formatDate(entry.at)}</strong><p>{entry.note}</p>{entry.decision && <p>{labels[entry.decision]}</p>}{safeLink(entry.url) && <a className={styles.link} href={safeLink(entry.url)} target="_blank" rel="noopener noreferrer">Buka hasil versi ini</a>}</div>)}</details>}
        </div>}
    </>;
}
