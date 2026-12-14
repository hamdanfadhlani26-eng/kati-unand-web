"use client";

import { useState } from "react";
import { BIDANG_MINAT_OPTIONS } from "@/lib/bidangMinat";
import { findMentors } from "@/lib/mentorMatching";
import styles from "./Mentoring.module.css";

export default function MentorDirectory({ data, userId, busy, onRequest, onProfile, onRequests, onApply, onPrograms }) {
    const [query, setQuery] = useState("");
    const [field, setField] = useState("");
    const [availableOnly, setAvailableOnly] = useState(false);
    const interests = Array.isArray(data.profile?.bidang_minat) ? data.profile.bidang_minat : [];
    const mentors = findMentors({ mentors: data.mentors, people: data.people, availability: data.mentorAvailability || [], interests, query, field, availableOnly });
    const ownMentor = data.mentors.find(mentor => mentor.user_id === userId);
    return <>
        <div className={styles.sectionHead}><div><h2>Temukan mentor yang cocok</h2><p className={styles.muted}>Bandingkan keahlian, pengalaman, dan jadwal. Pilih mentor lalu ajukan tujuan pendampingan Anda.</p></div>
            {!ownMentor || ownMentor.status !== "approved" ? <button className={styles.secondary} onClick={onApply}>{ownMentor ? "Perbarui pendaftaran mentor" : "Daftar sebagai mentor"}</button> : null}
        </div>
        {interests.length ? <p className={styles.notice}>Diurutkan berdasarkan kesamaan bidang dengan minat Anda: <strong>{interests.join(", ")}</strong>. <button className={styles.link} onClick={onProfile}>Ubah minat</button></p>
            : <p className={styles.notice}>Tambahkan minat pada profil untuk melihat mentor yang sesuai di urutan awal. <button className={styles.link} onClick={onProfile}>Lengkapi minat saya</button></p>}
        <section className={styles.card}><div className={styles.formGrid}>
            <label className={styles.search}>Cari mentor<input value={query} onChange={event => setQuery(event.target.value)} placeholder="Nama atau keahlian…" /></label>
            <label className={styles.search}>Bidang pendampingan<select value={field} onChange={event => setField(event.target.value)}><option value="">Semua bidang</option>{BIDANG_MINAT_OPTIONS.map(option => <option key={option.label}>{option.label}</option>)}</select></label>
        </div><label className={styles.check}><input type="checkbox" checked={availableOnly} onChange={event => setAvailableOnly(event.target.checked)} />Hanya mentor yang masih memiliki slot</label></section>
        <p className={styles.muted}>{mentors.length} mentor ditemukan</p>
        <div className={styles.grid}>{mentors.map(mentor => {
            const request = (data.mentorRequests || []).find(item => item.mentor_id === mentor.user_id && item.participant_id === userId && ["pending", "accepted"].includes(item.status));
            return <article key={mentor.user_id} className={styles.card}>
                <div className={styles.sectionHead}><span className={styles.eyebrow}>MENTOR AKTIF</span><span className={styles.status} data-status={mentor.slots > 0 ? "approved" : "pending"}>{mentor.slots === null ? "Ketersediaan belum tersedia" : mentor.slots > 0 ? `${mentor.slots} slot tersedia` : "Kapasitas penuh"}</span></div>
                <h3>{mentor.name}</h3><p><strong>{mentor.expertise}</strong></p>
                {!!mentor.matches.length && <p className={styles.notice}>Sesuai minat: {mentor.matches.join(", ")}</p>}
                <div className={styles.facts}>{(mentor.specialties || []).map(specialty => <span key={specialty}>{specialty}</span>)}</div>
                <p>{mentor.experience}</p><p className={styles.muted}><strong>Ketersediaan:</strong> {mentor.availability}</p>
                <details><summary>Alur pendampingan</summary><p>Kirim minat, tujuan, dan waktu yang tersedia. Mentor atau pengelola meninjau pengajuan dan memberikan kesepakatan jadwal melalui halaman Pengajuan mentor.</p></details>
                <div className={styles.actions}>
                    {mentor.user_id === userId ? <span className={styles.muted}>Ini profil mentor Anda.</span> : request ? <button className={styles.secondary} onClick={onRequests}>{request.status === "accepted" ? "Lihat pendampingan" : "Lihat pengajuan saya"}</button>
                        : <button className={styles.primary} disabled={busy || !data.matchingAvailable || mentor.slots === 0} onClick={() => data.profile ? onRequest(mentor) : onProfile()}>{!data.matchingAvailable ? "Pengajuan sedang disiapkan" : mentor.slots === 0 ? "Kapasitas penuh" : data.profile ? "Pilih mentor ini" : "Lengkapi profil untuk memilih"}</button>}
                    {data.programs.some(program => program.mentor_id === mentor.user_id) && <button className={styles.link} onClick={() => onPrograms(mentor.user_id)}>Lihat program mentor</button>}
                </div>
            </article>;
        })}</div>
        {!mentors.length && <div className={styles.empty}>Belum ada mentor yang cocok dengan filter ini. Coba bidang lain atau hapus pencarian.</div>}
    </>;
}
