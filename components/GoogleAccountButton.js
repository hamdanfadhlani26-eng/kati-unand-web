"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { startGoogle, googleError } from "@/lib/googleAccount.mjs";
import { useAccount } from "./AccountProvider";
import styles from "./mentoring/Mentoring.module.css";

export default function GoogleAccountButton() {
    const { session, ready } = useAccount();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    if (session?.user?.identities?.some(identity => identity.provider === "google")) return <p className={styles.muted}>Akun terhubung · Gunakan Google yang sama untuk masuk di perangkat lain.</p>;
    async function connect() {
        if (busy) return;
        setBusy(true); setError("");
        try {
            const response = await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL + "/auth/v1/settings", { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY } });
            if (!response.ok) throw new Error("Pengaturan login belum dapat diperiksa. Periksa koneksi lalu coba lagi.");
            const settings = await response.json();
            if (!settings.external?.google) throw new Error(googleError({ code: "provider_disabled" }));
            window.location.assign(await startGoogle(supabase.auth, sessionStorage, window.location.origin, window.location.pathname + window.location.search));
        }
        catch (err) { setError(err.message); setBusy(false); }
    }
    return <div>
        <button type="button" className={styles.primary} disabled={busy || !ready} onClick={connect}>{busy ? "Membuka Google…" : session?.user ? "Hubungkan Google" : "Masuk dengan Google"}</button>
        {error && <p className={styles.error} role="alert">{error}</p>}
    </div>;
}
