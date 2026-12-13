"use client";

import Link from "next/link";
import TalentList from "./TalentList";
import TalentPoolNavigation from "@/components/TalentPoolNavigation";
import { useEmailGate } from "@/lib/emailGate";
import EmailGateScreen from "@/components/EmailGateScreen";
import styles from "@/components/mentoring/Mentoring.module.css";

export default function TalentPool() {
    const { isUnlocked, checking, submitEmail } = useEmailGate("talent-pool");
    if (checking) return <div style={{ minHeight: "60vh" }} />;
    if (!isUnlocked) return <EmailGateScreen page="talent-pool" onUnlock={submitEmail} />;

    return <div className={styles.page}>
        <header className={styles.header}><p className={styles.eyebrow}>ALUMNOVA TALENT POOL</p><h1>Temukan talenta. Bangun peluang.</h1><p>Profil profesional dan jejaring untuk langkah karier berikutnya.</p></header>
        <TalentPoolNavigation />
        <div className={styles.workspace}>
            <section className={styles.card}><div className={styles.sectionHead}><div><h2>Profil Anda, peluang berikutnya.</h2><p className={styles.muted}>Daftar atau perbarui profil dengan akun Alumnova. Gunakan email yang sama jika sudah pernah terdaftar.</p></div><Link href="/talent-pool/edit" className={styles.primary} style={{ textDecoration: "none" }}>Daftar / kelola profil saya →</Link></div></section>
            <TalentList />
        </div>
    </div>;
}
