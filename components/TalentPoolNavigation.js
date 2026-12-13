import Link from "next/link";
import styles from "./TalentPoolNavigation.module.css";

export default function TalentPoolNavigation({ active = "directory" }) {
    return (
        <nav className={styles.navigation} aria-label="Bagian Talent Pool">
            <Link href="/talent-pool" className={styles.item} aria-current={active === "directory" ? "page" : undefined}>
                <span className={styles.title}>Direktori Talenta</span>
                <span className={styles.description}>Temukan talenta, daftar, dan kelola profil profesional.</span>
            </Link>
            <Link href="/talent-pool/mentoring" className={styles.item} aria-current={active === "mentoring" ? "page" : undefined}>
                <span className={styles.title}>Pengembangan &amp; Mentoring <span className={styles.badge}>Demo</span></span>
                <span className={styles.description}>Bangun portofolio, temukan mentor, dan kerjakan proyek.</span>
            </Link>
        </nav>
    );
}
