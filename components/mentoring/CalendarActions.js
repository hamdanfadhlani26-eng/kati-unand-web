"use client";
import { calendarEvent, buildCalendar, googleCalendarUrl } from "@/lib/mentoringCalendar.mjs";
import styles from "./Mentoring.module.css";

export default function CalendarActions({ meeting, kind = "session" }) {
    const event = calendarEvent(meeting, kind);
    if (!event) return null;
    function download() {
        const url = URL.createObjectURL(new Blob([buildCalendar(event)], { type: "text/calendar;charset=utf-8" }));
        const a = document.createElement("a"); a.href = url; a.download = `alumnova-${event.id}.ics`; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    return <details style={{ margin: "12px 0" }}><summary>{kind === "task" ? "Ingatkan tenggat di kalender" : "Simpan ke kalender pribadi"}</summary>
        <p className={styles.muted}>{event.tentative ? "Jadwal belum dikonfirmasi. " : ""}Simpan satu kali dan atur notifikasi di aplikasi kalender. Jika jadwal berubah atau dibatalkan, ubah/hapus acara kalender Anda; salinan ini tidak diperbarui otomatis.</p>
        <div className={styles.actions}><a className={styles.secondary} href={googleCalendarUrl(event)} target="_blank" rel="noopener noreferrer">Google Calendar</a><button type="button" className={styles.secondary} onClick={download}>Unduh kalender (.ics)</button></div>
        <p className={styles.muted}>File .ics menyertakan pengingat 30 menit sebelumnya; dukungannya mengikuti aplikasi kalender Anda.</p>
    </details>;
}
