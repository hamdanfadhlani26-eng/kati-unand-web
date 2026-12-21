"use client";

import { useState } from "react";
import { MENTOR_SELECTION_OPEN, MENTOR_SELECTION_NOTICE } from "@/lib/mentoringAvailability.mjs";
import { BIDANG_MINAT_OPTIONS } from "@/lib/bidangMinat";
import { findExpertMentors } from "@/lib/mentorMatching";
import { safeLink } from "@/lib/mentoring";
import styles from "./Mentoring.module.css";

export default function MentorDirectory({ data, userId, busy, onRequest, onProfile, onRequests, onApply, onPrograms, expertId, onClearExpert }) {
    const [query, setQuery] = useState("");
    const [field, setField] = useState("");
    const [availableOnly, setAvailableOnly] = useState(false);
    const interests = Array.isArray(data.profile?.bidang_minat) ? data.profile.bidang_minat : [];
    const mentors = findExpertMentors({ experts: data.expertProfiles, mentors: data.mentors, availability: data.mentorAvailability || [], interests, query, field, availableOnly, expertId });
    const ownMentor = data.mentors.find(mentor => mentor.user_id === userId);
    return <>
        <div className={styles.sectionHead}><div><h2>Temukan mentor yang cocok</h2><p className={styles.muted}>Kenali bidang dan pengalaman para expert di Alumnova.</p></div>
            {!ownMentor || ownMentor.status !== "approved" ? <button className={styles.secondary} onClick={onApply}>{ownMentor ? "Perbarui pendaftaran mentor" : "Daftar sebagai mentor"}</button> : null}
        </div>
        {!MENTOR_SELECTION_OPEN && <p className={styles.notice} role="status">{MENTOR_SELECTION_NOTICE}</p>}
        {expertId && <p className={styles.notice}>Menampilkan expert yang Anda pilih dari direktori. <button className={styles.link} onClick={onClearExpert}>Lihat semua expert</button></p>}
        {!data.expertDirectoryAvailable && <p className={styles.notice}>Profil expert sudah dapat dilihat. Pengajuan pendampingan sedang diaktifkan oleh pengelola.</p>}
        {interests.length ? <p className={styles.notice}>Diurutkan berdasarkan kesamaan bidang dengan minat Anda: <strong>{interests.join(", ")}</strong>. <button className={styles.link} onClick={onProfile}>Ubah minat</button></p>
            : <p className={styles.notice}>Tambahkan minat pada profil untuk melihat mentor yang sesuai di urutan awal. <button className={styles.link} onClick={onProfile}>Lengkapi minat saya</button></p>}
        <section className={styles.card}><div className={styles.formGrid}>
            <label className={styles.search}>Cari mentor<input value={query} onChange={event => setQuery(event.target.value)} placeholder="Nama atau keahlian…" /></label>
            <label className={styles.search}>Bidang pendampingan<select value={field} onChange={event => setField(event.target.value)}><option value="">Semua bidang</option>{BIDANG_MINAT_OPTIONS.map(option => <option key={option.label}>{option.label}</option>)}</select></label>
        </div><label className={styles.check}><input type="checkbox" checked={availableOnly} onChange={event => setAvailableOnly(event.target.checked)} />Hanya mentor yang masih memiliki slot</label></section>
        <p className={styles.muted}>{mentors.length} mentor ditemukan</p>
        <div className={styles.grid}>{mentors.map(mentor => {
            const request = (data.mentorRequests || []).find(item => (item.expert_id === String(mentor.id) || (mentor.user_id && item.mentor_id === mentor.user_id)) && item.participant_id === userId && ["pending", "accepted"].includes(item.status));
            return <article key={mentor.id} className={styles.card}>
                <div className={styles.sectionHead}><span className={styles.eyebrow}>PROFILE EXPERT/MENTOR</span><span className={styles.status} data-status={mentor.slots > 0 ? "approved" : "pending"}>{mentor.inactive ? "Belum menerima pengajuan" : mentor.slots === null ? "Konfirmasi melalui pengelola" : mentor.slots > 0 ? `${mentor.slots} slot tersedia` : "Kapasitas penuh"}</span></div>
                {safeLink(mentor.foto_url) && <img src={safeLink(mentor.foto_url)} alt="" width={72} height={72} loading="lazy" style={{ borderRadius: "50%", objectFit: "cover" }} />}
                <h3>{mentor.name}</h3><p><strong>{mentor.expertise}</strong></p>
                <p className={styles.muted}>{[mentor.tempat_kerja, mentor.kota].filter(Boolean).join(" · ")}</p>
                {!!mentor.matches.length && <p className={styles.notice}>Sesuai minat: {mentor.matches.join(", ")}</p>}
                <div className={styles.facts}>{(mentor.specialties || []).map(specialty => <span key={specialty}>{specialty}</span>)}</div>
                <p>{mentor.experience}</p><p className={styles.muted}><strong>Ketersediaan:</strong> {mentor.availability}</p>
                {MENTOR_SELECTION_OPEN && <details><summary>Alur pendampingan</summary><p>Kirim minat, tujuan, dan waktu yang tersedia. {mentor.user_id ? "Mentor atau pengelola akan meninjau pengajuan Anda." : "Pengelola mengonfirmasi kesediaan expert dan menghubungkan akun mentornya terlebih dahulu."} Pengajuan belum berarti pendampingan disetujui. Pantau keputusan dan jadwal di dashboard Anda.</p></details>}
                <div className={styles.actions}>
                    {mentor.user_id === userId ? <span className={styles.muted}>Ini profil mentor Anda.</span> : request ? <button className={styles.secondary} onClick={onRequests}>{request.status === "accepted" ? "Lihat pendampingan" : "Lihat pengajuan saya"}</button>
                        : <button className={styles.primary} disabled={!MENTOR_SELECTION_OPEN || busy || !data.expertDirectoryAvailable || mentor.slots === 0 || mentor.inactive} onClick={() => { if (MENTOR_SELECTION_OPEN) { if (data.profile) onRequest(mentor); else onProfile(); } }}>{!MENTOR_SELECTION_OPEN ? "Pemilihan mentor belum dibuka" : !data.expertDirectoryAvailable ? "Pengajuan sedang disiapkan" : mentor.inactive ? "Belum menerima pengajuan" : mentor.slots === 0 ? "Kapasitas penuh" : data.profile ? "Pilih mentor ini" : "Lengkapi profil untuk memilih"}</button>}
                    {safeLink(mentor.linkedin_url) && <a className={styles.link} href={safeLink(mentor.linkedin_url)} target="_blank" rel="noopener noreferrer">Profil LinkedIn</a>}
                    {data.programs.some(program => program.mentor_id === mentor.user_id) && <button className={styles.link} onClick={() => onPrograms(mentor.user_id)}>Lihat program mentor</button>}
                </div>
            </article>;
        })}</div>
        {!mentors.length && <div className={styles.empty}>Belum ada mentor yang cocok dengan filter ini. Coba bidang lain atau hapus pencarian.</div>}
    </>;
}
