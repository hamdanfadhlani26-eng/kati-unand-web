// Presentation-only equivalent of the secured session workflow RPC.
export function upgradeDemo(state) {
    if (state.sessionWorkflowAvailable) return state;
    return { ...state, sessionWorkflowAvailable: true, mentorMeetings: state.mentorMeetings.map(m => ({ topic: 'Review portofolio & rencana karier', duration_minutes: 60, location: 'Ruang diskusi alumni (contoh)', schedule_version: 1, response_status: m.id === 'session-practice' || m.status === 'completed' ? 'confirmed' : 'pending', response_note: '', task_status: 'none', task_version: 0, submission_history: [], ...m })) };
}
export function updateSessionDemo(state, actor, action, id, payload = {}, now = Date.now()) {
    const next = structuredClone(upgradeDemo(state));
    const m = next.mentorMeetings.find(item => item.id === id);
    const req = next.mentorRequests.find(r => r.id === (m?.request_id || payload.request_id));
    if (!req) throw Error('Pendampingan tidak ditemukan.');
    const menteeAction = ['meeting_respond','followup_submit'].includes(action);
    if ((menteeAction ? req.participant_id : req.mentor_id) !== actor) throw Error('Anda tidak memiliki akses untuk tindakan ini.');
    if (req.status !== 'accepted') throw Error('Pendampingan tidak aktif.');
    const required = (key, max) => { const value = String(payload[key] || '').trim(); if (!value || value.length > max) throw Error(`Lengkapi ${key}, maksimal ${max} karakter.`); return value; };
    const link = value => { const text=String(value||'').trim(); if (!text) return ''; let url;try{url=new URL(text);}catch{throw Error('Tautan tidak valid.');}if(!['http:','https:'].includes(url.protocol))throw Error('Gunakan tautan HTTP atau HTTPS.');return url.href; };
    if (action.startsWith('meeting_') && id) {
        if (!m || m.status !== 'scheduled') throw Error('Sesi sudah selesai atau dibatalkan.');
        if (Number(payload.schedule_version) !== m.schedule_version) throw Error('Jadwal berubah. Muat ulang sebelum melanjutkan.');
    }
    if (action === 'meeting_save') {
        const stamp=Date.parse(payload.starts_at),duration=Number(payload.duration_minutes),topic=required('topic',200),location=String(payload.location||'').trim().slice(0,500),url=link(payload.meeting_url);
        if (!Number.isFinite(stamp)) throw Error('Isi tanggal dan jam pertemuan.');
        if (!Number.isInteger(duration)||duration<15||duration>240) throw Error('Durasi harus 15 sampai 240 menit.');
        if (!location&&!url) throw Error('Isi tempat atau tautan pertemuan.');
        if (next.mentorMeetings.some(s=>s.request_id===req.id&&s.id!==id&&s.status!=='cancelled'&&Date.parse(s.starts_at)===stamp)) throw Error('Sudah ada pertemuan pada waktu tersebut.');
        const fields={topic,duration_minutes:duration,location,meeting_url:url,starts_at:new Date(stamp).toISOString(),response_status:'pending',response_note:''};
        if (m) Object.assign(m,fields,{schedule_version:m.schedule_version+1});
        else next.mentorMeetings.push({id:crypto.randomUUID(),request_id:req.id,status:'scheduled',note:'',schedule_version:1,task_status:'none',task_version:0,submission_history:[],...fields});
    } else if (action === 'meeting_respond') {
        if (!['confirmed','change_requested'].includes(payload.decision)) throw Error('Pilih respons jadwal.');
        m.response_status=payload.decision;m.response_note=payload.decision==='change_requested'?required('note',1000):String(payload.note||'').slice(0,1000);
    } else if (action === 'meeting_complete') {
        if (Date.parse(m.starts_at)>now) throw Error('Sesi mendatang belum dapat ditandai terlaksana.');
        if (m.response_status!=='confirmed') throw Error('Mentee perlu mengonfirmasi jadwal terlebih dahulu.');
        const body=required('note',2000),task=required('task_title',1000),due=Date.parse(payload.task_due_at);
        if (!Number.isFinite(due)||due<Date.parse(m.starts_at)) throw Error('Isi tenggat setelah waktu sesi.');
        Object.assign(m,{status:'completed',note:body,completed_at:new Date(now).toISOString(),task_title:task,task_due_at:new Date(due).toISOString(),task_status:'open',task_version:1});
    } else if (action === 'meeting_cancel') m.status='cancelled';
    else {
        if (!m||m.status!=='completed'||m.task_status==='none') throw Error('Sesi belum memiliki tindak lanjut.');
        if (Number(payload.task_version)!==m.task_version) throw Error('Tindak lanjut berubah. Muat ulang sebelum melanjutkan.');
        const body=required('note',2000),at=new Date(now).toISOString();
        if (action==='followup_submit') {
            if (!['open','revision'].includes(m.task_status)) throw Error('Hasil sudah dikirim atau tindak lanjut sudah selesai.');
            const url=link(payload.result_url);
            Object.assign(m,{task_status:'submitted',progress_note:body,result_url:url,submitted_at:at,task_version:m.task_version+1});
            m.submission_history.push({type:'submission',at,note:body,url});
        } else if (action==='followup_review') {
            if (m.task_status!=='submitted') throw Error('Belum ada hasil yang menunggu tinjauan.');
            if (!['completed','revision'].includes(payload.decision)) throw Error('Pilih selesai atau perlu perbaikan.');
            Object.assign(m,{task_status:payload.decision,review_note:body,reviewed_at:at,task_version:m.task_version+1});
            m.submission_history.push({type:'review',at,note:body,decision:payload.decision});
        } else throw Error('Tindakan tidak dikenal.');
    }
    return next;
}
