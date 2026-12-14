export const MENTEE_STATUS = { pending: 'Menunggu persetujuan', accepted: 'Pendampingan aktif', completed: 'Pendampingan selesai', rejected: 'Belum diterima', withdrawn: 'Dibatalkan' };
const priority = { accepted: 0, pending: 1, completed: 2, rejected: 3, withdrawn: 4 };
export function menteeDashboard(data, userId, selectedId, now) {
    const requests = (data.mentorRequests || []).filter(r => r.participant_id === userId).sort((a, b) => (priority[a.status] ?? 5) - (priority[b.status] ?? 5) || (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0));
    const selected = requests.find(r => r.id === selectedId) || requests[0];
    const ids = new Set(requests.map(r => r.id));
    const mine = (data.mentorMeetings || []).filter(m => ids.has(m.request_id));
    const meetings = mine.filter(m => m.request_id === selected?.id);
    const upcoming = selected?.status === 'accepted' ? meetings.filter(m => m.status === 'scheduled' && Date.parse(m.starts_at) >= now).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at)) : [];
    return { requests, selected, upcoming, history: meetings.filter(m => m.status === 'completed').sort((a, b) => Date.parse(b.starts_at) - Date.parse(a.starts_at)),
        pending: requests.filter(r => r.status === 'pending').length,
        mentors: new Set(requests.filter(r => r.status === 'accepted').map(r => r.mentor_id)).size,
        completedSessions: mine.filter(m => m.status === 'completed').length,
        mentor: (data.mentors || []).find(m => m.user_id === selected?.mentor_id) };
}
