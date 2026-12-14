"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

const AccountContext = createContext(null);

export default function AccountProvider({ children }) {
    const [account, setAccount] = useState({ session: null, ready: false, error: null });

    useEffect(() => {
        let active = true;
        let revision = 0;
        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
            revision += 1;
            if (active) setAccount({ session, ready: true, error: null });
        });
        const initialRevision = revision;
        supabase.auth.getSession().then(({ data, error }) => {
            if (active && revision === initialRevision) setAccount({ session: data.session, ready: true, error });
        }).catch(error => {
            if (active && revision === initialRevision) setAccount({ session: null, ready: true, error });
        });
        return () => { active = false; subscription.unsubscribe(); };
    }, []);

    return <AccountContext.Provider value={account}>{children}</AccountContext.Provider>;
}

export function useAccount() {
    const account = useContext(AccountContext);
    if (!account) throw new Error("AccountProvider belum terpasang.");
    return account;
}
