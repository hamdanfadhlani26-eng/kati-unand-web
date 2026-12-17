"use client";
import { useEffect, useRef, useState } from "react";
import { BIDANG_MINAT_OPTIONS } from "@/lib/bidangMinat";
import { fromWibInput, toWibInput, uploadMentoringFile } from "@/lib/mentoring";
import { supabase } from "@/lib/supabase";
import styles from "./Mentoring.module.css";

export function Dialog({ title, onClose, children, busy }) {
    const ref = useRef(null);
    useEffect(() => { const dialog = ref.current; dialog.showModal(); return () => dialog.close(); }, []);
    return <dialog className={styles.dialog} ref={ref} onCancel={event => { if (busy) event.preventDefault(); else onClose(); }}>
        <div className={styles.sectionHead}><h2>{title}</h2><button type="button" className={styles.secondary} onClick={onClose} disabled={busy} aria-label="Tutup dialog">×</button></div>
        {children}
    </dialog>;
}

export function ActionForm({ config, userId, onSubmit, busy, error }) {
    async function submit(event) {
        event.preventDefault();
        const values = Object.fromEntries(new FormData(event.currentTarget));
        for (const field of config.fields || []) if (field.type === "number") values[field.name] = Number(values[field.name]);
        await onSubmit(async () => {
            const file = values.attachment;
            delete values.attachment;
            if (config.upload) values.file_path = file?.size ? await uploadMentoringFile(file, userId) : config.initial?.file_path || "";
            if (values.remove_attachment === "on") values.file_path = "";
            delete values.remove_attachment;
            return { ...config.extra, ...values };
        });
    }
    return <form className={styles.form} onSubmit={submit}>
        {config.description && <p className={styles.muted}>{config.description}</p>}
        {(config.fields || []).map(field => <label key={field.name}>{field.label}
            {field.type === "select" ? <select name={field.name} defaultValue={config.initial?.[field.name] ?? field.options[0][0]} required={field.required !== false}>{field.options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
                : field.type === "textarea" ? <textarea name={field.name} defaultValue={config.initial?.[field.name] || ""} required={field.required !== false} maxLength={field.maxLength || 3000} rows={4} />
                    : <input name={field.name} type={field.type || "text"} defaultValue={config.initial?.[field.name] ?? field.defaultValue ?? ""} required={field.required !== false} min={field.min} max={field.max} maxLength={field.maxLength || 200} />}
        </label>)}
        {config.upload && <label>Lampiran privat (opsional, maksimal 2 MB)<input type="file" name="attachment" accept="application/pdf,image/png,image/jpeg,image/webp" />{config.initial?.file_path && <span className={styles.check}><input type="checkbox" name="remove_attachment" />Lepaskan lampiran yang sekarang</span>}</label>}
        {config.consent && <label className={styles.check}><input type="checkbox" required />{config.consent}</label>}
        {error && <p className={styles.error} role="alert">{error}</p>}
        <button className={styles.primary} disabled={busy}>{busy ? "Menyimpan…" : config.submitLabel || "Simpan"}</button>
    </form>;
}

export function ProfileForm({ profile, user, onSave, busy, error }) {
    const [interests, setInterests] = useState(profile?.bidang_minat || []);
    const [experiences, setExperiences] = useState(profile?.experience?.length ? profile.experience : [{ role: "", tempat: "" }]);
    async function submit(event) {
        event.preventDefault(); const fields = new FormData(event.currentTarget); const values = Object.fromEntries(fields);
        await onSave(async () => {
            for (const [field, target, type] of [["photo", "foto_url", "image/"], ["cv", "cv_url", "application/pdf"]]) {
                const file = values[field]; delete values[field];
                if (file?.size) {
                    if (!file.type.startsWith(type)) throw new Error(field === "photo" ? "Pilih foto PNG, JPG, atau WebP." : "CV harus berupa PDF.");
                    const path = await uploadMentoringFile(file, user.id, "talent-media");
                    values[target] = supabase.storage.from("talent-media").getPublicUrl(path).data.publicUrl;
                } else values[target] = profile?.[target] || "";
                if (values[`remove_${field}`] === "on") values[target] = "";
                delete values[`remove_${field}`];
            }
            return { ...values, consent: fields.has("consent"), bidang_minat: interests, experience: experiences.filter(e => e.role.trim() || e.tempat.trim()).slice(0, 4) };
        });
    }
    const fields = [["nama", "Nama lengkap", true], ["angkatan", "Angkatan"], ["no_hp", "Nomor HP", true], ["wa_number", "WhatsApp publik (format 628…)"], ["target_role", "Peran karier yang dituju"], ["linkedin_url", "LinkedIn", false, "url"], ["instagram_url", "Instagram", false, "url"]];
    return <form onSubmit={submit} className={styles.form}>
        <div className={styles.notice}>Profil ini menggunakan email <strong>{user.email}</strong>. Perubahan tersimpan di Talent Pool Alumnova.</div>
        <div className={styles.formGrid}>{fields.map(([name, label, required, type]) => <label key={name}>{label}<input name={name} defaultValue={profile?.[name] || ""} type={type || "text"} required={required} maxLength={type === "url" ? 2000 : name === "nama" ? 150 : 100} /></label>)}
            <label>Tahap karier<select name="career_stage" defaultValue={profile?.career_stage || "Awal karier"}>{["Mahasiswa", "Awal karier", "Profesional", "Transisi karier", "Wirausaha"].map(v => <option key={v}>{v}</option>)}</select></label>
        </div>
        {[["deskripsi_diri", "Tentang diri"], ["mentoring_goal", "Tujuan pengembangan"], ["portfolio", "Ringkasan portofolio"], ["final_project", "Proyek akhir"]].map(([name, label]) => <label key={name}>{label}<textarea name={name} defaultValue={profile?.[name] || ""} maxLength={2000} rows={3} /></label>)}
        <fieldset><legend>Bidang minat</legend><div className={styles.tags}>{BIDANG_MINAT_OPTIONS.map(({ label }) => <label className={styles.check} key={label}><input type="checkbox" checked={interests.includes(label)} onChange={event => setInterests(event.target.checked ? [...interests, label] : interests.filter(x => x !== label))} />{label}</label>)}</div></fieldset>
        <fieldset><legend>Pengalaman (maksimal empat)</legend>{experiences.map((item, index) => <div className={styles.formGrid} key={index}>
            <label>Peran<input value={item.role} maxLength={200} onChange={event => setExperiences(experiences.map((v, i) => i === index ? { ...v, role: event.target.value } : v))} /></label>
            <label>Organisasi/perusahaan<input value={item.tempat} maxLength={200} onChange={event => setExperiences(experiences.map((v, i) => i === index ? { ...v, tempat: event.target.value } : v))} /></label>
        </div>)}{experiences.length < 4 && <button className={styles.secondary} type="button" onClick={() => setExperiences([...experiences, { role: "", tempat: "" }])}>Tambah pengalaman</button>}</fieldset>
        <div className={styles.formGrid}>{[["photo", "Foto profil", "image/png,image/jpeg,image/webp", "foto_url"], ["cv", "CV (PDF)", "application/pdf", "cv_url"]].map(([name, label, accept, key]) => <label key={name}>{label}<input type="file" name={name} accept={accept} />{profile?.[key] && <span className={styles.check}><input type="checkbox" name={`remove_${name}`} />Lepaskan dari profil</span>}</label>)}</div>
        <p className={styles.muted}>Foto dan CV yang diunggah memiliki tautan publik. Gunakan berkas yang boleh dibagikan; jangan unggah dokumen identitas atau data rahasia.</p>
        <label className={styles.check}><input name="consent" type="checkbox" defaultChecked={!!profile?.consent} />Tampilkan profil dan kontak publik saya di Direktori Talenta.</label>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <button className={styles.primary} disabled={busy}>{busy ? "Menyimpan…" : "Simpan profil Talent Pool"}</button>
    </form>;
}

export function ProgramForm({ program, sessions, onSave, busy, error }) {
    const [count, setCount] = useState(sessions?.length || 3);
    async function submit(event) {
        event.preventDefault(); const raw = Object.fromEntries(new FormData(event.currentTarget));
        await onSave(async () => ({ ...raw, capacity: Number(raw.capacity), weeks: Number(raw.weeks), deadline: fromWibInput(raw.deadline), sessions: Array.from({ length: count }, (_, i) => ({ title: raw[`session_title_${i}`], starts_at: fromWibInput(raw[`session_date_${i}`]), minutes: Number(raw[`session_minutes_${i}`]), qa_minutes: Number(raw[`session_qa_${i}`]), meeting_url: raw[`session_url_${i}`] })) }));
    }
    return <form onSubmit={submit} className={styles.form}>
        <p className={styles.muted}>Gunakan studi kasus yang diizinkan untuk dibagikan. Pengelola memeriksa program sebelum membuka pendaftaran.</p>
        {[["title", "Judul program", 200], ["audience", "Sasaran dan prasyarat peserta", 1000], ["skill", "Kompetensi fokus", 200]].map(([name, label, max]) => <label key={name}>{label}<input name={name} defaultValue={program?.[name] || ""} required maxLength={max} /></label>)}
        <div className={styles.formGrid}><label>Kuota pendaftar<input name="capacity" type="number" min={1} max={30} defaultValue={program?.capacity || 8} required /></label>
            <label>Durasi<select name="weeks" defaultValue={program?.weeks || 6}>{[4, 6, 8].map(v => <option value={v} key={v}>{v} minggu</option>)}</select></label>
            <label>Tenggat pendaftaran (WIB)<input name="deadline" type="datetime-local" defaultValue={toWibInput(program?.deadline)} required /></label>
        </div>
        {[["problem", "Studi kasus / masalah"], ["scope", "Lingkup dan izin penggunaan data"], ["deliverable", "Tugas dan hasil yang diserahkan"], ["rubric", "Kriteria penilaian"]].map(([name, label]) => <label key={name}>{label}<textarea name={name} defaultValue={program?.[name] || ""} required maxLength={3000} rows={3} /></label>)}
        <label>Jumlah webinar<select value={count} onChange={event => setCount(Number(event.target.value))}><option value={2}>2 webinar</option><option value={3}>3 webinar</option></select></label>
        {Array.from({ length: count }, (_, i) => <fieldset key={i}><legend>Webinar {i + 1}</legend><div className={styles.formGrid}>
            <label>Agenda<input name={`session_title_${i}`} required maxLength={200} defaultValue={sessions?.[i]?.title || ["Bedah kasus & penugasan", count === 2 ? "Presentasi & evaluasi" : "Klinik proyek", "Presentasi & evaluasi"][i]} /></label>
            <label>Tanggal dan jam (WIB)<input name={`session_date_${i}`} type="datetime-local" required defaultValue={toWibInput(sessions?.[i]?.starts_at)} /></label>
            <label>Durasi total (menit)<input name={`session_minutes_${i}`} type="number" min={30} max={240} defaultValue={sessions?.[i]?.minutes || 90} required /></label>
            <label>Q&A dalam sesi (menit)<input name={`session_qa_${i}`} type="number" min={10} max={120} defaultValue={sessions?.[i]?.qa_minutes || 20} required /></label>
            <label>Tautan pertemuan privat<input name={`session_url_${i}`} type="url" maxLength={2000} defaultValue={sessions?.[i]?.meeting_url || ""} required /></label>
        </div></fieldset>)}
        <label className={styles.check}><input type="checkbox" required />Saya memiliki izin menggunakan materi dan bersedia menyediakan waktu untuk webinar serta peninjauan proyek.</label>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <button className={styles.primary} disabled={busy}>{busy ? "Mengirim…" : "Ajukan program untuk ditinjau"}</button>
    </form>;
}
