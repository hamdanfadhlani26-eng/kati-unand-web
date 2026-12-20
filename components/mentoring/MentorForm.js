"use client";

import { useState } from "react";
import { BIDANG_MINAT_OPTIONS } from "@/lib/bidangMinat";
import styles from "./Mentoring.module.css";

export default function MentorForm({ initial, profile, candidates, busy, error, onSave }) {
    const [specialties, setSpecialties] = useState(initial?.specialties || []);
    const [validation, setValidation] = useState("");
    const [target, setTarget] = useState("");
    const selected = candidates ? candidates.find(person => person.user_id === target) : profile;
    async function submit(event) {
        event.preventDefault();
        if (!specialties.length || specialties.length > 8) { setValidation("Pilih satu sampai delapan bidang pendampingan."); return; }
        setValidation("");
        const fields = new FormData(event.currentTarget);
        const values = Object.fromEntries(fields);
        delete values.target_user_id;
        await onSave(target || null, async () => ({ ...values, capacity: Number(values.capacity || 3), consent: fields.has("consent"), specialties }));
    }
    return <form className={styles.form} onSubmit={submit}>
        <p className={styles.muted}>Cukup profil profesional singkat dan bidang yang bersedia Anda dampingi.</p>
        {candidates && <label>Akun calon mentor<select name="target_user_id" value={target} onChange={event => setTarget(event.target.value)} required><option value="">Pilih calon mentor</option>{candidates.map(person => <option key={person.user_id} value={person.user_id}>{person.nama}</option>)}</select></label>}
        <div className={styles.formGrid} key={target}>
            <label>Nama lengkap<input name="nama" required maxLength={150} autoComplete="name" defaultValue={selected?.nama || ""} /></label>
            <label>Jabatan saat ini<input name="jabatan" required maxLength={200} defaultValue={selected?.experience?.[0]?.role || ""} placeholder="Contoh: General Manager Operasional" /></label>
            <label>Perusahaan / organisasi<input name="perusahaan" required maxLength={200} defaultValue={selected?.experience?.[0]?.tempat || ""} /></label>
        </div>
        <fieldset><legend>Bidang yang dapat didampingi (pilih maksimal 8)</legend><div className={styles.tags}>{BIDANG_MINAT_OPTIONS.map(({ label }) => <label key={label} className={styles.check}><input type="checkbox" checked={specialties.includes(label)} onChange={event => setSpecialties(event.target.checked ? [...specialties, label] : specialties.filter(value => value !== label))} />{label}</label>)}</div></fieldset>
        <details><summary>Tambahan profil & ketersediaan (opsional)</summary>
            <label>Ringkasan pengalaman / topik pendampingan<textarea name="experience" rows={2} maxLength={1000} defaultValue={initial?.experience || ""} placeholder="Singkat saja, misalnya: 15 tahun memimpin operasi dan pengembangan tim." /></label>
            <label>LinkedIn / profil profesional<input name="linkedin_url" type="url" maxLength={2000} defaultValue={selected?.linkedin_url || initial?.evidence_url || ""} /></label>
            <label>Ketersediaan waktu<input name="availability" maxLength={500} defaultValue={initial?.availability || ""} placeholder="Boleh dikosongkan; disepakati bersama mentee" /></label>
            <label>Jumlah mentee aktif<input name="capacity" type="number" min={1} max={30} defaultValue={initial?.capacity || 3} /></label>
        </details>
        <p className={styles.notice}>Setelah persetujuan akhir pengelola, profil profesional akan otomatis tampil di Profile Expert/Mentor dan dapat dipilih mentee.</p>
        <label className={styles.check}><input name="consent" type="checkbox" required />{candidates ? "Mentor telah menyetujui pendaftaran dan penayangan profil profesionalnya di Profile Expert/Mentor." : "Informasi ini benar. Saya bersedia mendampingi mentee dan menampilkan profil profesional saya di Profile Expert/Mentor setelah disetujui pengelola."}</label>
        {(error || validation) && <p className={styles.error} role="alert">{error || validation}</p>}
        <button className={styles.primary} disabled={busy || (candidates && !candidates.length)}>{busy ? "Menyimpan…" : candidates ? "Daftarkan mentor" : "Kirim pendaftaran mentor"}</button>
    </form>;
}
