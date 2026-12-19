export function mentoringReminders(data, userId, now) {
    const result = [];
    const requests = (data.mentorRequests || []).filter(r => r.participant_id === userId || r.mentor_id === userId || data.isAdmin);
    const add = (id, title, detail, view, meetingId, priority = 2, due = 0) => result.push({ id, title, detail, view, meetingId, priority, due });
    for (const r of requests) {
        const mentee = r.participant_id === userId;
        if (r.status === 'pending') add('request-' + r.id, mentee ? 'Pengajuan menunggu keputusan' : 'Tinjau pengajuan pendampingan', mentee ? r.mentor_name || r.expert_name : r.participant_name, 'mentorRequests', null, mentee ? 4 : 1);
        if (r.status !== 'accepted') continue;
        const meetings = (data.mentorMeetings || []).filter(m => m.request_id === r.id);
        const name = mentee ? r.mentor_name : r.participant_name;
        if (!meetings.some(m => m.status === 'scheduled')) add('schedule-' + r.id, mentee ? 'Menunggu jadwal berikutnya' : 'Atur sesi berikutnya atau selesaikan pendampingan', name, 'mentorRequests', null, 3);
        for (const m of meetings) {
            const starts = Date.parse(m.starts_at);
            const due = Date.parse(m.task_due_at);
            if (m.status === 'scheduled') {
                let title;
                if (m.response_status === 'change_requested') title = mentee ? 'Permintaan ubah jadwal menunggu mentor' : 'Mentee meminta perubahan jadwal';
                else if (m.response_status !== 'confirmed') title = mentee ? 'Konfirmasi kehadiran Anda' : 'Menunggu konfirmasi mentee';
                else if (starts <= now) title = mentee ? 'Sesi menunggu catatan mentor' : 'Catat hasil sesi dan tindak lanjut';
                else title = starts - now <= 86400000 ? 'Sesi dalam 24 jam' : 'Sesi mendatang';
                add('meeting-' + m.id, title, [name, m.topic].filter(Boolean).join(' · '), 'reminders', m.id, starts <= now || m.response_status === 'change_requested' || (mentee && m.response_status !== 'confirmed') ? 1 : starts - now <= 86400000 ? 2 : 3, starts);
            }
            if (m.status === 'completed' && ['open', 'revision', 'submitted'].includes(m.task_status)) {
                const overdue = due < now && m.task_status !== 'submitted';
                const title = m.task_status === 'submitted' ? (mentee ? 'Hasil Anda menunggu tinjauan' : 'Tinjau hasil mentee') : m.task_status === 'revision' ? (mentee ? 'Perbaiki hasil sesuai masukan mentor' : 'Menunggu perbaikan mentee') : mentee ? 'Kerjakan tindak lanjut sesi' : 'Pantau tindak lanjut mentee';
                add('task-' + m.id, (overdue ? 'Lewat tenggat · ' : '') + title, [name, m.task_title].filter(Boolean).join(' · '), 'reminders', m.id, overdue ? 0 : m.task_status === 'submitted' && !mentee ? 1 : 2, due);
            }
        }
    }
    const own = (data.mentors || []).find(m => m.user_id === userId);
    if (own && own.status !== 'approved') add('application', own.status === 'revision' ? 'Perbaiki pendaftaran mentor' : own.status === 'rejected' ? 'Pendaftaran mentor belum diterima' : 'Pendaftaran mentor sedang ditinjau', own.review_note || '', 'programs', null, own.status === 'revision' ? 1 : 4);
    if (data.isAdmin) {
        const pending = (data.mentors || []).filter(m => m.status === 'pending').length;
        if (pending) add('admin-mentors', `Tinjau ${pending} pendaftaran mentor`, 'Verifikasi identitas, keahlian, lalu terbitkan profil.', 'admin', null, 1);
    }
    return result.sort((a, b) => a.priority - b.priority || (a.due || Infinity) - (b.due || Infinity) || a.id.localeCompare(b.id));
}
