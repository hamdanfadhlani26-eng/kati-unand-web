"use client";
import { useEffect, useState } from "react";
import { mentoringReminders } from "@/lib/mentoringReminders.mjs";
import { formatDate } from "@/lib/mentoring";
import styles from "./Mentoring.module.css";

export default function MentoringReminders({ data, userId, onOpen, full = false }) {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(timer); }, []);
    const items = mentoringReminders(data, userId, now);
    const render = item => <div className={styles.session} key={item.id}>
        <div><strong>{item.title}</strong>{item.detail && <p>{item.detail}</p>}{Number.isFinite(item.due) && item.due > 0 && <p className={styles.muted}>{formatDate(item.due)}</p>}</div>
        <button className={styles.secondary} onClick={() => onOpen(item)}>{item.meetingId ? "Buka sesi" : "Lihat detail"}</button>
    </div>;
    return <section className={styles.card} aria-label="Pengingat mentoring">
        <h3>Pengingat & langkah berikutnya · {items.length}</h3><p className={styles.muted}>Diperbarui saat dashboard dibuka. Untuk pengingat di luar web, simpan sesi atau tenggat ke kalender pribadi.</p>
        {(full ? items : items.slice(0, 5)).map(render)}
        {!full && items.length > 5 && <details><summary>{items.length - 5} pengingat lainnya</summary>{items.slice(5).map(render)}</details>}
        {!items.length && <p>Belum ada tindakan yang menunggu. Mulai dengan memilih mentor atau mendaftar sebagai mentor.</p>}
    </section>;
}
