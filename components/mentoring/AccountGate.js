"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAccount } from "@/components/AccountProvider";
import { readableError } from "@/lib/mentoring";
import styles from "./Mentoring.module.css";

export default function AccountGate() {
    const { error: sessionError } = useAccount();
    const [email, setEmail] = useState("");
    const [sentTo, setSentTo] = useState("");
    const [busy, setBusy] = useState(false);
    const [remaining, setRemaining] = useState(0);
    const [notice, setNotice] = useState("");
    const [error, setError] = useState("");

    useEffect(() => {
        if (!remaining) return;
        const timer = setTimeout(() => setRemaining(value => Math.max(0, value - 1)), 1000);
        return () => clearTimeout(timer);
    }, [remaining]);

    async function sendCode(event) {
        event?.preventDefault();
        if (busy || remaining) return;
        const address = (sentTo || email).trim().toLowerCase();
        setBusy(true); setError(""); setNotice("");
        try {
            const { error: authError } = await supabase.auth.signInWithOtp({
                email: address,
                options: { shouldCreateUser: true, emailRedirectTo: window.location.origin + window.location.pathname },
            });
            if (authError) throw authError;
            setSentTo(address); setRemaining(60);
            setNotice("Periksa kotak masuk dan spam. Masukkan kode dari email di bawah. Jika email berisi tautan masuk, Anda juga bisa membukanya.");
        } catch (err) {
            setError(readableError(err));
            if (err.status === 429) setRemaining(60);
        } finally { setBusy(false); }
    }

    async function verify(event) {
        event.preventDefault();
        if (busy) return;
        const token = new FormData(event.currentTarget).get("token").trim();
        setBusy(true); setError("");
        try {
            const { data, error: authError } = await supabase.auth.verifyOtp({ email: sentTo, token, type: "email" });
            if (authError) throw authError;
            if (!data.session) throw new Error("Sesi belum terbentuk. Minta kode baru dan coba lagi.");
        } catch (err) { setError(readableError(err)); } finally { setBusy(false); }
    }

    return <section className={styles.auth}>
        <span className={styles.eyebrow}>SATU AKUN ALUMNOVA</span>
        <h2>{sentTo ? "Periksa email Anda" : "Masuk ke Alumnova"}</h2>
        <p>{sentTo ? <>Verifikasi dikirim ke <strong>{sentTo}</strong>.</> : "Cukup gunakan email Anda, tanpa password. Sekali masuk untuk Talent Pool, mentoring, dan fitur alumni lainnya."}</p>
        {!sentTo ? <form onSubmit={sendCode} className={styles.form}>
            <label>Email<input name="email" type="email" required autoComplete="email" maxLength={254} value={email} onChange={event => setEmail(event.target.value)} disabled={busy} /></label>
            <small>Gunakan email profil Talent Pool Anda. Akun baru dibuat otomatis saat pertama kali masuk.</small>
            <button disabled={busy || remaining > 0} className={styles.primary}>{busy ? "Mengirim…" : remaining ? "Coba lagi dalam " + remaining + " detik" : "Lanjut dengan email"}</button>
        </form> : <>
            {notice && <p className={styles.success} role="status">{notice}</p>}
            <form onSubmit={verify} className={styles.form}>
                <label>Kode dari email<input key={sentTo} name="token" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,10}" minLength={6} maxLength={10} required disabled={busy} /></label>
                <button disabled={busy} className={styles.primary}>{busy ? "Memproses…" : "Verifikasi dan masuk"}</button>
            </form>
            <div className={styles.actions}>
                <button type="button" className={styles.link} disabled={busy || remaining > 0} onClick={sendCode}>{remaining ? "Kirim ulang dalam " + remaining + " detik" : "Kirim ulang email"}</button>
                <button type="button" className={styles.link} disabled={busy} onClick={() => { setSentTo(""); setError(""); setNotice(""); }}>Ganti email</button>
            </div>
        </>}
        {(error || sessionError) && <p className={styles.error} role="alert">{error || readableError(sessionError)}</p>}
    </section>;
}
