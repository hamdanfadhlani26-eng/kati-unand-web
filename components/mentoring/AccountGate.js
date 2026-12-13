"use client";
import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { readableError } from "@/lib/mentoring";
import styles from "./Mentoring.module.css";

export default function AccountGate({ recovery = false, onRecovered }) {
    const [mode, setMode] = useState("login");
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState("");
    const [error, setError] = useState("");
    async function submit(event) {
        event.preventDefault(); setBusy(true); setError(""); setNotice("");
        const fields = Object.fromEntries(new FormData(event.currentTarget));
        const email = fields.email?.trim().toLowerCase();
        const redirect = `${window.location.origin}/talent-pool/mentoring`;
        try {
            let result;
            if (recovery) result = await supabase.auth.updateUser({ password: fields.password });
            else if (mode === "register") result = await supabase.auth.signUp({ email, password: fields.password, options: { emailRedirectTo: redirect } });
            else if (mode === "reset") result = await supabase.auth.resetPasswordForEmail(email, { redirectTo: redirect + "?recovery=1" });
            else if (mode === "resend") result = await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: redirect } });
            else result = await supabase.auth.signInWithPassword({ email, password: fields.password });
            if (result.error) throw result.error;
            if (recovery) { onRecovered(); return; }
            if (mode !== "login") setNotice(mode === "reset" ? "Jika email terdaftar, tautan pengaturan kata sandi akan dikirim. Periksa kotak masuk dan spam." : "Periksa kotak masuk dan spam untuk mengonfirmasi email, kemudian masuk ke akun Anda.");
        } catch (err) { setError(readableError(err)); } finally { setBusy(false); }
    }
    const titles = { login: "Masuk ke Talent Pool", register: "Buat akun Alumnova", reset: "Atur ulang kata sandi", resend: "Kirim ulang konfirmasi" };
    return <section className={styles.auth}>
        <span className={styles.eyebrow}>SATU AKUN, SATU PERJALANAN KARIER</span>
        <h2>{recovery ? "Buat kata sandi baru" : titles[mode]}</h2>
        <p>Gunakan email yang sama dengan profil Talent Pool Anda. Setelah email dikonfirmasi, profil yang sudah ada akan ditautkan ke akun ini.</p>
        <form onSubmit={submit} className={styles.form}>
            {!recovery && <label>Email<input name="email" type="email" required autoComplete="email" maxLength={254} /></label>}
            {(recovery || ["login", "register"].includes(mode)) && <label>Kata sandi<input name="password" type="password" required minLength={mode === "login" && !recovery ? 1 : 12} maxLength={128} autoComplete={mode === "login" && !recovery ? "current-password" : "new-password"} />{(recovery || mode === "register") && <small>Minimal 12 karakter.</small>}</label>}
            {error && <p className={styles.error} role="alert">{error}</p>}
            {notice && <p className={styles.success} role="status">{notice}</p>}
            <button disabled={busy} className={styles.primary}>{busy ? "Memproses…" : recovery ? "Simpan kata sandi" : mode === "login" ? "Masuk" : mode === "register" ? "Daftar dan konfirmasikan email" : "Kirim tautan email"}</button>
        </form>
        {!recovery && <div className={styles.actions}>{Object.entries({ login: "Sudah punya akun", register: "Buat akun", reset: "Lupa kata sandi", resend: "Kirim ulang konfirmasi" }).filter(([key]) => key !== mode).map(([key, label]) => <button key={key} type="button" className={styles.link} onClick={() => { setMode(key); setError(""); setNotice(""); }}>{label}</button>)}</div>}
    </section>;
}
