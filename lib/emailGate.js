"use client";
import { useAccount } from "@/components/AccountProvider";

export function useEmailGate() {
    const { email, ready } = useAccount();
    return { isUnlocked: !!email, checking: !ready };
}
