import { DEMO_MENTOR, demoDashboard, updateMentorDemo } from './mentorDemo.mjs';
import { NEW_DEMO_MENTEE, updateMenteeDemo } from './menteeDemo.mjs';

export const PRACTICE_KEY = 'alumnova-mentoring-practice-v1';
export const EXPERT_COLUMNS = 'id,nama,jabatan,tempat_kerja,deskripsi,foto_url,industri,kategori,kota';
export function publicPracticeExpert(value) {
    if (!value?.id || !value.nama) throw Error('Profil expert tidak tersedia. Muat ulang direktori.');
    return Object.fromEntries(EXPERT_COLUMNS.split(',').map(key => [key, String(value[key] || '').slice(0, key === 'deskripsi' ? 10000 : 2000)]));
}
export function newPractice(expert = null, now = Date.now()) {
    return { practiceVersion: 1, revision: 0, createdAt: now, expert: expert ? publicPracticeExpert(expert) : null,
        sessionWorkflowAvailable: true, mentorRequests: [], mentorMeetings: [], menteeProfiles: [{ ...NEW_DEMO_MENTEE }] };
}
export function readPractice(raw) {
    if (!raw) return null;
    try {
        const state = JSON.parse(raw);
        if (state.practiceVersion !== 1 || !Number.isInteger(state.revision) || !Array.isArray(state.mentorRequests) || !Array.isArray(state.mentorMeetings) || !Array.isArray(state.menteeProfiles)) return null;
        if (state.expert) state.expert = publicPracticeExpert(state.expert);
        if (state.mentorRequests.some(r => r.mentor_id !== DEMO_MENTOR.user_id || r.participant_id !== NEW_DEMO_MENTEE.user_id)) return null;
        return state;
    } catch { return null; }
}
const mentorActions = new Set(['request_review', 'request_complete', 'meeting_save', 'meeting_complete', 'meeting_cancel', 'followup_review']);
const menteeActions = new Set(['mentor_request', 'request_withdraw', 'meeting_respond', 'followup_submit']);
export function practiceAction(state, role, action, id, payload, now = Date.now()) {
    if (!state.expert) throw Error('Pilih expert untuk memulai latihan.');
    if (!(role === 'mentor' ? mentorActions : role === 'mentee' ? menteeActions : new Set()).has(action)) throw Error('Tindakan tidak tersedia untuk peran ini.');
    const next = role === 'mentor' ? updateMentorDemo(state, action, id, payload, now) : updateMenteeDemo(state, NEW_DEMO_MENTEE.user_id, action, id, payload, now);
    next.revision = state.revision + 1;
    next.mentorRequests = next.mentorRequests.map(r => ({ ...r, mentor_name: state.expert.nama, expert_id: state.expert.id, expert_name: state.expert.nama }));
    return next;
}
export function practiceData(state) {
    const mentor = { ...DEMO_MENTOR, nama: state.expert?.nama || 'Mentor Uji', expertise: state.expert?.jabatan || 'Pendampingan karier' };
    return { ...demoDashboard(state), mentors: [mentor], userId: NEW_DEMO_MENTEE.user_id, profile: NEW_DEMO_MENTEE, mentor, matchingAvailable: true };
}
export function practiceStep(state) {
    const request = state.mentorRequests.find(r => ['pending', 'accepted'].includes(r.status)) || state.mentorRequests.at(-1);
    if (!state.expert || !request) return { role: 'mentee', text: state.expert ? 'Ajukan tujuan pendampingan ke expert pilihan Anda.' : 'Pilih expert dari direktori untuk memulai.', step: 1 };
    if (request.status === 'pending') return { role: 'mentor', text: 'Terima atau tolak pengajuan Bima dari sisi mentor.', step: 2 };
    if (['rejected', 'withdrawn'].includes(request.status)) return { role: 'mentee', text: 'Pengajuan ditutup. Anda dapat mengajukan kembali atau mengulang latihan.', step: 1 };
    if (request.status === 'completed') return { role: 'mentee', text: 'Latihan selesai. Periksa riwayat catatan dan hasil dari kedua sisi.', step: 6 };
    const meetings = state.mentorMeetings.filter(m => m.request_id === request.id);
    const task = meetings.find(m => ['open', 'revision', 'submitted'].includes(m.task_status));
    if (task) return { role: task.task_status === 'submitted' ? 'mentor' : 'mentee', text: task.task_status === 'submitted' ? 'Tinjau hasil mentee: terima atau minta perbaikan.' : task.task_status === 'revision' ? 'Perbaiki hasil sesuai masukan mentor, lalu kirim kembali.' : 'Kirim progres dan hasil tindak lanjut dari sisi mentee.', step: 5 };
    const planned = meetings.find(m => m.status === 'scheduled');
    if (planned) return { role: planned.response_status === 'pending' ? 'mentee' : 'mentor', text: planned.response_status === 'pending' ? 'Konfirmasi hadir atau minta perubahan jadwal dari sisi mentee.' : planned.response_status === 'change_requested' ? 'Ubah jadwal sesuai usulan mentee, lalu minta konfirmasi kembali.' : 'Setelah waktu sesi tiba, catat pembahasan, tugas, dan tenggat dari sisi mentor.', step: 4 };
    if (meetings.some(m => m.status === 'completed')) return { role: 'mentor', text: 'Tindak lanjut sudah diterima. Selesaikan pendampingan dari detail Bima.', step: 6 };
    return { role: 'mentor', text: 'Buka Bima Saputra pada Mentee saya, lalu atur jadwal sesi.', step: 3 };
}
