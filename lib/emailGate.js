"use client";

import { useAccount } from "@/components/AccountProvider";

// Catatan email/formulir lama di browser bukan bukti kepemilikan email.
export function useEmailGate() {
    const { session, ready } = useAccount();
    return { isUnlocked: !!session?.user, checking: !ready };
}
