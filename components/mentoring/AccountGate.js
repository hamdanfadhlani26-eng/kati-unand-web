"use client";

import { useState } from "react";
import { useAccount } from "@/components/AccountProvider";
import styles from "./Mentoring.module.css";

export default function AccountGate() {
    const { registerVisitor } = useAccount();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    async function submit(event) {
        event.preventDefault();
        if (busy) return;
        const email = new FormData(event.currentTarget).get("email");
        setBusy(true); setError("");
        try { await registerVisitor(email); }
        catch (err) { setError(err.message); }
        finally { setBusy(false); }
    }
    return <section className={styles.auth}>
        <span className={styles.eyebrow}>SELAMAT DATANG DI ALUMNOVA</span>
        <h2>Masukkan email untuk melanjutkan</h2>
        <p>Email Anda dicatat sebagai pengunjung. Setelah itu, langsung jelajahi Talent Pool, mentoring, dan fitur alumni.</p>
        <form onSubmit={submit} className={styles.form}>
            <label>Email<input name="email" type="email" required autoComplete="email" maxLength={254} disabled={busy} placeholder="nama@email.com" /></label>
            {error && <p className={styles.error} role="alert">{error}</p>}
            <button disabled={busy} className={styles.primary}>{busy ? "Menyimpan…" : "Lanjut ke Alumnova"}</button>
        </form>
    </section>;
}
