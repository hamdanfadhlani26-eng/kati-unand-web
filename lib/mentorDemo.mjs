// Synthetic presentation data only. This module never calls Auth or Supabase.
export const DEMO_STORAGE_KEY = 'alumnova-mentor-demo-v1';
export const DEMO_MENTOR = { user_id: 'demo-mentor', nama: 'Arif Pratama', email: 'mentor.demo@example.com', capacity: 5, status: 'approved', expertise: 'Supply Chain & Pengembangan Karier' };
const month = value => new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', timeZone: 'Asia/Jakarta' }).format(new Date(value));
export function createMentorDemo(now = Date.now()) {
    const people = [
        ['nadia', 'Nadia Putri', 'pending', 'Supply Chain & Logistics', 'Menyusun jalur karier menuju posisi supply chain analyst.', 'Mahasiswa tingkat akhir', '2022'],
        ['rizky', 'Rizky Ramadhan', 'pending', 'PPIC', 'Memahami perencanaan produksi dan menyiapkan wawancara kerja.', 'Lulusan baru', '2021'],
        ['salsa', 'Salsa Amalia', 'accepted', 'Supply Chain & Logistics', 'Membuat portofolio analisis persediaan untuk melamar pekerjaan.', 'Lulusan baru', '2020'],
        ['fajar', 'Fajar Maulana', 'accepted', 'Pengembangan Karier', 'Memperbaiki CV dan berlatih wawancara berbasis pengalaman.', 'Awal karier', '2019'],
        ['dinda', 'Dinda Maharani', 'completed', 'PPIC', 'Menyelesaikan studi kasus perencanaan produksi dan rencana karier.', 'Awal karier', '2018'],
    ];
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));
    const monthStart = Date.parse(today.slice(0, 7) + '-01T00:00:00+07:00');
    const past = new Date(Math.max(monthStart, now - 3600000)).toISOString();
    return { version: 1, createdAt: now,
        mentorRequests: people.map(([id, name, status, interest, goal]) => ({ id: 'request-' + id, mentor_id: DEMO_MENTOR.user_id, participant_id: id, participant_name: name, mentor_name: DEMO_MENTOR.nama, status, interest, goal, availability: 'Sabtu pagi atau hari kerja setelah pukul 19.00 WIB', review_note: status === 'completed' ? 'Portofolio selesai dan rencana pengembangan sudah disusun.' : '', schedule_note: '', meeting_url: '' })),
        menteeProfiles: people.map(([id, name, , interest, , stage, year]) => ({ user_id: id, nama: name, bidang_minat: [interest], career_stage: stage, angkatan: year, target_role: 'Supply Chain Analyst', deskripsi_diri: 'Profil contoh alumni Teknik Industri Universitas Andalas untuk demonstrasi mentoring.', portfolio: 'Studi kasus pengolahan data persediaan dan perencanaan produksi.' })),
        mentorMeetings: [
            { id: 'session-salsa', request_id: 'request-salsa', starts_at: past, status: 'completed', note: 'Membahas struktur portofolio. Tindak lanjut: lengkapi visualisasi stok dan kesimpulan analisis.' },
            { id: 'session-fajar', request_id: 'request-fajar', starts_at: past, status: 'completed', note: 'Meninjau CV dan berlatih jawaban wawancara. Tindak lanjut: tulis pencapaian dengan angka.' },
            { id: 'session-dinda', request_id: 'request-dinda', starts_at: past, status: 'completed', note: 'Studi kasus selesai. Mentee siap melanjutkan lamaran ke posisi PPIC.' },
            { id: 'session-practice', request_id: 'request-salsa', starts_at: new Date(now - 60000).toISOString(), status: 'scheduled', note: '' },
            { id: 'session-next', request_id: 'request-fajar', starts_at: new Date(now + 86400000).toISOString(), status: 'scheduled', note: '' },
        ],
    };
}
export function demoDashboard(state, now = Date.now()) {
    const count = status => state.mentorRequests.filter(r => r.status === status).length;
    return { ...state, dashboardAvailable: true, mentorAvailability: [{ mentor_id: DEMO_MENTOR.user_id, occupied: count('accepted') }], mentorKpis: { sessionsThisMonth: state.mentorMeetings.filter(m => m.status === 'completed' && month(m.starts_at) === month(now)).length } };
}
export function updateMentorDemo(state, action, id, payload = {}, now = Date.now()) {
    const next = structuredClone(state);
    const note = () => { const value = String(payload.note || '').trim(); if (!value || value.length > 2000) throw Error('Isi catatan, maksimal 2.000 karakter.'); return value; };
    const meeting = next.mentorMeetings.find(m => m.id === id);
    const request = next.mentorRequests.find(r => r.id === (action.startsWith('meeting_') ? meeting?.request_id || payload.request_id : id));
    if (!request) throw Error('Pendampingan tidak ditemukan.');
    if (action === 'request_review') {
        if (request.status !== 'pending') throw Error('Pengajuan sudah ditinjau.');
        if (!['accepted', 'rejected'].includes(payload.decision)) throw Error('Pilih keputusan.');
        if (payload.decision === 'accepted' && next.mentorRequests.filter(r => r.status === 'accepted').length >= DEMO_MENTOR.capacity) throw Error('Kuota mentor sudah penuh.');
        request.status = payload.decision; request.review_note = note();
    } else {
        if (request.status !== 'accepted') throw Error('Pendampingan tidak aktif.');
        if (action === 'request_complete') {
            request.status = 'completed'; request.review_note = note();
            next.mentorMeetings.filter(m => m.request_id === id && m.status === 'scheduled').forEach(m => { m.status = 'cancelled'; });
        } else {
            if (id && (!meeting || meeting.status !== 'scheduled')) throw Error('Sesi sudah selesai atau dibatalkan.');
            if (action === 'meeting_save') {
                const stamp = Date.parse(payload.starts_at);
                if (!Number.isFinite(stamp)) throw Error('Isi tanggal dan jam pertemuan.');
                if (next.mentorMeetings.some(m => m.request_id === request.id && m.id !== id && m.status !== 'cancelled' && Date.parse(m.starts_at) === stamp)) throw Error('Sudah ada pertemuan pada waktu tersebut.');
                const url = String(payload.meeting_url || '').trim();
                if (url && !/^https?:\/\//i.test(url)) throw Error('Gunakan tautan HTTP atau HTTPS.');
                if (meeting) Object.assign(meeting, { starts_at: new Date(stamp).toISOString(), meeting_url: url });
                else next.mentorMeetings.push({ id: crypto.randomUUID(), request_id: request.id, starts_at: new Date(stamp).toISOString(), meeting_url: url, status: 'scheduled', note: '' });
            } else if (action === 'meeting_complete' && meeting) {
                if (Date.parse(meeting.starts_at) > now) throw Error('Sesi mendatang belum dapat ditandai terlaksana.');
                Object.assign(meeting, { status: 'completed', note: note(), completed_at: new Date(now).toISOString() });
            } else if (action === 'meeting_cancel' && meeting) meeting.status = 'cancelled';
            else throw Error('Tindakan tidak dikenal.');
        }
    }
    return next;
}
