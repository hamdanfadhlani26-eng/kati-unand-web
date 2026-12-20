"use client";

import { useState } from "react";
import { useAccount } from "@/components/AccountProvider";
import GoogleAccountButton from "@/components/GoogleAccountButton";
import Link from "next/link";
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
        <h2>Masuk ke Alumnova</h2>
        <p>Gunakan Google untuk membuka profil dan riwayat mentoring yang sama di HP atau laptop, tanpa password Alumnova.</p>
        <GoogleAccountButton />
        <p><Link className={styles.link} href="/talent-pool/mentoring/akun-uji">Coba Akun Uji: pilih expert dan berganti mentor/mentee tanpa login →</Link></p>
        <p>Atau lanjut sebagai pengunjung dengan email. Akses mentoring pengunjung tersimpan di browser ini; hubungkan Google sebelum berpindah perangkat.</p>
        <form onSubmit={submit} className={styles.form}>
            <label>Email<input name="email" type="email" required autoComplete="email" maxLength={254} disabled={busy} placeholder="nama@email.com" /></label>
            {error && <p className={styles.error} role="alert">{error}</p>}
            <button disabled={busy} className={styles.primary}>{busy ? "Menyimpan…" : "Lanjut ke Alumnova"}</button>
        </form>
    </section>;
}
