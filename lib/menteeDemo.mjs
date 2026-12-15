import { DEMO_MENTOR } from './mentorDemo.mjs';
import { updateSessionDemo } from './sessionDemo.mjs';
export const NEW_DEMO_MENTEE = { user_id: 'bima', nama: 'Bima Saputra', bidang_minat: ['Supply Chain & Logistics'], career_stage: 'Lulusan baru', angkatan: '2021', target_role: 'Supply Chain Analyst', deskripsi_diri: 'Profil fiktif untuk mencoba alur pengajuan mentoring.' };
export function demoMentees(state) {
    return state.menteeProfiles.some(p => p.user_id === 'bima') ? state.menteeProfiles : [...state.menteeProfiles, NEW_DEMO_MENTEE];
}
export function updateMenteeDemo(state, userId, action, id, payload = {}, now = Date.now()) {
    if (['meeting_respond','followup_submit'].includes(action)) return updateSessionDemo(state, userId, action, id, payload, now);
    const profile = demoMentees(state).find(p => p.user_id === userId);
    if (!profile) throw Error('Pilih profil mentee demo.');
    const next = structuredClone(state);
    if (action === 'mentor_request') {
        if (id !== DEMO_MENTOR.user_id) throw Error('Mentor demo tidak ditemukan.');
        if (next.mentorRequests.some(r => r.participant_id === userId && r.mentor_id === id && ['pending','accepted'].includes(r.status))) throw Error('Anda sudah memiliki pengajuan atau pendampingan aktif dengan mentor ini.');
        if (next.mentorRequests.filter(r => r.status === 'accepted').length >= DEMO_MENTOR.capacity) throw Error('Kuota mentor sudah penuh.');
        const fields = {};
        for (const [key,max] of [['interest',150],['goal',2000],['availability',500]]) { fields[key] = String(payload[key] || '').trim(); if (!fields[key] || fields[key].length > max) throw Error('Lengkapi minat, tujuan, dan waktu yang tersedia.'); }
        if (!next.menteeProfiles.some(p => p.user_id === userId)) next.menteeProfiles.push(profile);
        next.mentorRequests.push({ id: crypto.randomUUID(), mentor_id: id, mentor_name: DEMO_MENTOR.nama, participant_id: userId, participant_name: profile.nama, ...fields, status: 'pending', created_at: new Date(now).toISOString(), review_note: '', schedule_note: '', meeting_url: '' });
    } else if (action === 'request_withdraw') {
        const request = next.mentorRequests.find(r => r.id === id && r.participant_id === userId);
        if (!request || !['pending','accepted'].includes(request.status)) throw Error('Pengajuan tidak dapat dibatalkan.');
        request.status = 'withdrawn';
        next.mentorMeetings.filter(m => m.request_id === id && m.status === 'scheduled').forEach(m => { m.status = 'cancelled'; });
    } else throw Error('Mentee hanya dapat mengajukan atau membatalkan pendampingan.');
    return next;
}
