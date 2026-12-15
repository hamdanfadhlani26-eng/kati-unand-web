"use client";

import styles from "./Mentoring.module.css";

export default function ExpertMentorAdmin({ data, busy, onLink }) {
    const experts = data.expertProfiles || [];
    const candidates = data.mentors.filter(mentor => mentor.status === "approved" && !experts.some(expert => expert.mentor_id === mentor.user_id));
    return <section className={styles.card}>
        <h3>Hubungkan Profile Expert/Mentor</h3>
        <p>Konfirmasi identitas dan kesediaan expert, lalu pilih akun mentornya. Jika akun belum tersedia, minta expert melengkapi profil Talent Pool, daftarkan sebagai mentor, dan selesaikan pemeriksaan pendaftarannya.</p>
        <p className={styles.muted}>Pengajuan yang menunggu pengelola akan diteruskan ke akun mentor setelah dihubungkan. Persetujuan pendampingan tetap dilakukan per pengajuan.</p>
        {!data.expertDirectoryAvailable && <p className={styles.notice}>Penghubungan expert sedang diaktifkan.</p>}
        {experts.map(expert => {
            const waiting = (data.mentorRequests || []).filter(request => request.expert_id === String(expert.id) && !request.mentor_id && request.status === "pending").length;
            return <div key={expert.id} className={styles.session}>
                <div><strong>{expert.nama}</strong><p className={styles.muted}>{expert.jabatan}{waiting ? ` · ${waiting} pengajuan menunggu` : ""}</p></div>
                {expert.mentor_id ? <span className={styles.status} data-status={expert.mentor_active ? "approved" : "pending"}>{expert.mentor_active ? "Akun mentor terhubung" : "Akun belum aktif"}</span>
                    : <button className={styles.secondary} disabled={busy || !data.expertDirectoryAvailable || !candidates.length} onClick={() => onLink(expert, candidates)}>Hubungkan akun mentor</button>}
            </div>;
        })}
        {!candidates.length && <p className={styles.muted}>Belum ada akun mentor aktif yang belum terhubung. Selesaikan pendaftaran mentor terlebih dahulu.</p>}
    </section>;
}
