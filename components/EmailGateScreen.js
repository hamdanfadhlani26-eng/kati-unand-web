"use client";

import AccountGate from "@/components/mentoring/AccountGate";
import styles from "@/components/mentoring/Mentoring.module.css";

export default function EmailGateScreen() {
    return <div className={styles.page}>
        <header className={styles.header}><p className={styles.eyebrow}>SELAMAT DATANG DI ALUMNOVA</p><h1>Satu akses untuk perjalanan Anda.</h1><p>Terhubung dengan talenta, mentor, dan peluang alumni.</p></header>
        <div className={styles.workspace}><AccountGate /></div>
    </div>;
}
