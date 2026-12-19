"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { finishGoogle } from "@/lib/googleAccount.mjs";
import { useAccount } from "@/components/AccountProvider";
import styles from "@/components/mentoring/Mentoring.module.css";

export default function GoogleCallback() {
    const { registerVisitor } = useAccount();
    const started = useRef(null);
    const [error, setError] = useState("");
    useEffect(() => {
        let active = true;
        if (!started.current) started.current = (async () => {
            const result = await finishGoogle(supabase.auth, sessionStorage, window.location.href);
            // Auth is already established; a tracking outage must not discard the account.
            await registerVisitor(result.user.email).catch(() => {});
            return result.next;
        })();
        started.current.then(next => { if (active) window.location.replace(next); }).catch(err => { if (active) setError(err.message); });
        return () => { active = false; };
    }, [registerVisitor]);
    return <div className={styles.page}><div className={styles.workspace}><section className={styles.card}>
        <h1>{error ? "Google belum terhubung" : "Menyiapkan akun Anda…"}</h1>
        {error ? <><p className={styles.error} role="alert">{error}</p><Link className={styles.primary} href="/talent-pool/mentoring">Kembali ke Alumnova</Link></> : <p role="status">Memeriksa akun dan membuka kembali ruang Anda.</p>}
    </section></div></div>;
}
