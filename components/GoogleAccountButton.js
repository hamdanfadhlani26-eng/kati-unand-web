"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { startGoogle, googleError } from "@/lib/googleAccount.mjs";
import { useAccount } from "./AccountProvider";
import styles from "./mentoring/Mentoring.module.css";

export default function GoogleAccountButton({ loginOnly = false, returnTo }) {
    const { session, ready } = useAccount();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [confirmSwitch, setConfirmSwitch] = useState(false);
    if (!loginOnly && session?.user?.identities?.some(identity => identity.provider === "google")) return <p className={styles.muted}>Akun terhubung · Gunakan Google yang sama untuk masuk di perangkat lain.</p>;
    async function connect(existingAccount = false) {
        if (busy) return;
        setBusy(true); setError("");
        try {
            const response = await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL + "/auth/v1/settings", { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY } });
            if (!response.ok) throw new Error("Pengaturan login belum dapat diperiksa. Periksa koneksi lalu coba lagi.");
            const settings = await response.json();
            if (!settings.external?.google) throw new Error(googleError({ code: "provider_disabled" }));
            window.location.assign(await startGoogle(supabase.auth, sessionStorage, window.location.origin, returnTo || window.location.pathname + window.location.search, Date.now(), { mode: existingAccount ? "login" : "auto", switchConfirmed: existingAccount && confirmSwitch }));
        }
        catch (err) { setError(err.message); setBusy(false); }
    }
    function existingLogin() {
        if (session?.user) setConfirmSwitch(true);
        else connect(true);
    }
    return <div>
        {confirmSwitch ? <div className={styles.notice} role="group" aria-label="Konfirmasi masuk akun Google">
            <p>Anda akan masuk ke akun Google yang dipilih dan membuka riwayat akun tersebut. Data pada sesi pengunjung ini tidak otomatis dipindahkan. Setelah berpindah, sesi pengunjung yang belum terhubung tidak dapat dibuka kembali hanya dengan mengetik email.</p>
            <div className={styles.actions}><button type="button" className={styles.primary} disabled={busy || !ready} onClick={() => connect(true)}>{busy ? "Membuka Google…" : "Lanjut masuk dengan Google"}</button><button type="button" className={styles.secondary} disabled={busy} onClick={() => setConfirmSwitch(false)}>Tetap di sesi ini</button></div>
        </div> : <div className={styles.actions}>
            <button type="button" className={styles.primary} disabled={busy || !ready} onClick={() => loginOnly ? existingLogin() : connect()}>{busy ? "Membuka Google…" : loginOnly ? "Masuk ke akun Google saya" : session?.user ? "Hubungkan Google" : "Masuk dengan Google"}</button>
            {!loginOnly && session?.user && <button type="button" className={styles.secondary} disabled={busy || !ready} onClick={existingLogin}>Sudah punya akun Google? Masuk</button>}
        </div>}
        {error && <p className={styles.error} role="alert">{error}</p>}
    </div>;
}
