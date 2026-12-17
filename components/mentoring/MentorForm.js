"use client";

import { useState } from "react";
import { BIDANG_MINAT_OPTIONS } from "@/lib/bidangMinat";
import styles from "./Mentoring.module.css";

export default function MentorForm({ initial, candidates, busy, error, onSave }) {
    const [specialties, setSpecialties] = useState(initial?.specialties || []);
    const [validation, setValidation] = useState("");
    async function submit(event) {
        event.preventDefault();
        if (!specialties.length || specialties.length > 8) { setValidation("Pilih satu sampai delapan bidang pendampingan."); return; }
        setValidation("");
        const fields = new FormData(event.currentTarget);
        const values = Object.fromEntries(fields);
        const target = values.target_user_id || null;
        delete values.target_user_id;
        await onSave(target, async () => ({ ...values, capacity: Number(values.capacity), consent: fields.has("consent"), specialties }));
    }
    return <form className={styles.form} onSubmit={submit}>
        {candidates && <><label>Profil Talent Pool<select name="target_user_id" required defaultValue=""><option value="" disabled>Pilih calon mentor</option>{candidates.map(person => <option key={person.user_id} value={person.user_id}>{person.nama}{person.angkatan ? ` · ${person.angkatan}` : ""}</option>)}</select></label><small>Calon mentor perlu memiliki profil Talent Pool. Pendaftaran akan masuk antrean pemeriksaan pengelola.</small></>}
        <label>Keahlian utama<input name="expertise" required maxLength={300} defaultValue={initial?.expertise || ""} placeholder="Contoh: Supply chain dan perencanaan produksi" /></label>
        <fieldset><legend>Bidang pendampingan (pilih maksimal 8)</legend><div className={styles.tags}>{BIDANG_MINAT_OPTIONS.map(({ label }) => <label key={label} className={styles.check}><input type="checkbox" checked={specialties.includes(label)} onChange={event => setSpecialties(event.target.checked ? [...specialties, label] : specialties.filter(value => value !== label))} />{label}</label>)}</div></fieldset>
        <label>Pengalaman dan topik yang dapat didampingi<textarea name="experience" required rows={4} maxLength={3000} defaultValue={initial?.experience || ""} /></label>
        <label>Bukti pengalaman profesional<input name="evidence_url" type="url" required maxLength={2000} defaultValue={initial?.evidence_url || ""} /></label>
        <label>Ketersediaan waktu<textarea name="availability" required rows={2} maxLength={500} defaultValue={initial?.availability || ""} placeholder="Contoh: Sabtu pukul 09.00–11.00 WIB, daring" /></label>
        <label>Kapasitas pendampingan aktif<input name="capacity" type="number" min={1} max={30} required defaultValue={initial?.capacity || 8} /></label>
        <p className={styles.notice}>Setelah persetujuan akhir pengelola, profil profesional akan otomatis tampil di Profile Expert/Mentor dan dapat dipilih mentee.</p>
        <label className={styles.check}><input name="consent" type="checkbox" required />{candidates ? "Mentor telah menyetujui pendaftaran dan penayangan profil profesionalnya di Profile Expert/Mentor." : "Informasi ini benar. Saya bersedia mendampingi mentee dan menampilkan profil profesional saya di Profile Expert/Mentor setelah disetujui pengelola."}</label>
        {(error || validation) && <p className={styles.error} role="alert">{error || validation}</p>}
        <button className={styles.primary} disabled={busy || (candidates && !candidates.length)}>{busy ? "Menyimpan…" : candidates ? "Daftarkan mentor" : "Kirim pendaftaran mentor"}</button>
    </form>;
}
