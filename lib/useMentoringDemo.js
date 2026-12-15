"use client";
import { useEffect, useState } from "react";
import { createMentorDemo, DEMO_STORAGE_KEY } from "./mentorDemo.mjs";
import { upgradeDemo } from "./sessionDemo.mjs";

export function useMentoringDemo() {
    const [state, setState] = useState(null);
    useEffect(() => {
        function load() {
            let saved;
            try { saved = JSON.parse(localStorage.getItem(DEMO_STORAGE_KEY)); } catch {}
            const next = saved?.version === 1 && Array.isArray(saved.mentorRequests) && Array.isArray(saved.mentorMeetings) && Array.isArray(saved.menteeProfiles) ? upgradeDemo(saved) : createMentorDemo();
            if (next !== saved) { try { localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(next)); } catch {} }
            setState(next);
        }
        const changed = event => { if (event.key === DEMO_STORAGE_KEY || event.key === null) load(); };
        load(); window.addEventListener("storage", changed); window.addEventListener("focus", load);
        return () => { window.removeEventListener("storage", changed); window.removeEventListener("focus", load); };
    }, []);
    function saveState(next) {
        let persisted = true;
        try { localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(next)); } catch { persisted = false; }
        setState(next); return persisted;
    }
    return { state, saveState };
}
