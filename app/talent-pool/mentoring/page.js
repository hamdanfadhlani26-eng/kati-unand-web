"use client";

import { useEmailGate } from "@/lib/emailGate";
import EmailGateScreen from "@/components/EmailGateScreen";
import TalentPoolNavigation from "@/components/TalentPoolNavigation";
import styles from "./page.module.css";

export default function TalentMentoringPage() {
    const { isUnlocked, checking, submitEmail } = useEmailGate("talent-pool");

    if (checking) return <div className={styles.loading} role="status">Memuat Talent Pool…</div>;
    if (!isUnlocked) return <EmailGateScreen page="talent-pool" onUnlock={submitEmail} />;

    return (
        <div className={styles.page}>
            <header className={styles.header}>
                <p className={styles.eyebrow}>ALUMNOVA TALENT POOL</p>
                <h1>Pengalaman menjadi peluang.</h1>
                <p>Bangun portofolio, belajar bersama mentor, dan kembangkan kemampuan melalui proyek nyata.</p>
            </header>
            <TalentPoolNavigation active="mentoring" />
            <section className={styles.workspace} aria-label="Ruang pengembangan dan mentoring">
                <div className={styles.notice}>
                    <strong>Ruang uji coba mentoring</strong>
                    <p>Profil contoh dan persetujuan di sini adalah simulasi. Perubahan tersimpan di browser ini dan belum tersambung ke profil Talent Pool. Gunakan data contoh; ekspor data sebelum menghapus penyimpanan browser.</p>
                </div>
                <iframe
                    className={styles.frame}
                    src="/talent-mentoring/index.html"
                    title="Pengembangan talenta dan mentoring Alumnova — demo interaktif"
                    referrerPolicy="same-origin"
                />
            </section>
        </div>
    );
}
