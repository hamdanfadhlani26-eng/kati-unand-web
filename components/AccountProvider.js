"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { accountEmail } from "@/lib/googleAccount.mjs";

const AccountContext = createContext(null);
const EMAIL_KEY = "kati_gate_email";
const TS_KEY = "kati_gate_ts";
function savedEmail() {
    try {
        const email = localStorage.getItem(EMAIL_KEY)?.trim().toLowerCase();
        const age = Date.now() - Number(localStorage.getItem(TS_KEY));
        return email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && age >= 0 && age < 30 * 86400000 ? email : "";
    } catch { return ""; }
}
function rememberEmail(email) {
    try {
        if (email) { localStorage.setItem(EMAIL_KEY, email); localStorage.setItem(TS_KEY, String(Date.now())); }
        else { localStorage.removeItem(EMAIL_KEY); localStorage.removeItem(TS_KEY); }
    } catch { /* Access still works in this tab. */ }
}

export default function AccountProvider({ children }) {
    const [account, setAccount] = useState({ session: null, email: "", ready: false, error: null });
    useEffect(() => {
        let active = true;
        let revision = 0;
        const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
            revision += 1;
            const email = event === "SIGNED_OUT" ? "" : accountEmail(session, savedEmail());
            if (session || event === "SIGNED_OUT") rememberEmail(email);
            if (active) setAccount(previous => ({ ...previous, session, email, ready: true, error: null }));
        });
        const initialRevision = revision;
        supabase.auth.getSession().then(({ data, error }) => {
            if (active && revision === initialRevision) setAccount({ session: data.session, email: accountEmail(data.session, savedEmail()), ready: true, error });
        }).catch(error => {
            if (active && revision === initialRevision) setAccount({ session: null, email: savedEmail(), ready: true, error });
        });
        const changed = event => {
            if (event.key === EMAIL_KEY || event.key === TS_KEY || event.key === null) setAccount(previous => ({ ...previous, email: accountEmail(previous.session, savedEmail()) }));
        };
        window.addEventListener("storage", changed);
        return () => { active = false; subscription.unsubscribe(); window.removeEventListener("storage", changed); };
    }, []);

    async function registerVisitor(value) {
        const email = value.trim().toLowerCase();
        if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Format email tidak valid.");
        const page = window.location.pathname.replace(/^\//, "") || "beranda";
        const { error } = await supabase.from("email_gate_log").insert({ email, page });
        if (error) throw new Error("Email belum berhasil dicatat. Periksa koneksi lalu coba lagi.");
        rememberEmail(email);
        setAccount(previous => ({ ...previous, email, error: null }));
    }

    async function leave() {
        const { error } = await supabase.auth.signOut({ scope: "local" });
        if (error) throw error;
        try { localStorage.removeItem(EMAIL_KEY); localStorage.removeItem(TS_KEY); localStorage.removeItem("kati_gate_gform_verified"); } catch {}
        setAccount(previous => ({ ...previous, session: null, email: "", error: null }));
    }

    return <AccountContext.Provider value={{ ...account, registerVisitor, leave }}>{children}</AccountContext.Provider>;
}

export function useAccount() {
    const account = useContext(AccountContext);
    if (!account) throw new Error("AccountProvider belum terpasang.");
    return account;
}
