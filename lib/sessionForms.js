import { toWibInput } from "./mentoring";
const note = label => ({ name: "note", label, type: "textarea", maxLength: 2000 });
export function scheduleSession(request, meeting, enabled) {
    return { title: meeting ? "Ubah jadwal sesi" : `Atur jadwal: ${request.participant_name || "mentee"}`, action: "meeting_save", id: meeting?.id,
        extra: { request_id: request.id, schedule_version: meeting?.schedule_version || 1 },
        initial: { topic: meeting?.topic || "", starts_at: toWibInput(meeting?.starts_at), duration_minutes: meeting?.duration_minutes || 60, location: meeting?.location || "", meeting_url: meeting?.meeting_url || request.meeting_url || "" },
        description: enabled ? "Isi topik, waktu, durasi, dan tempat atau tautan. Perubahan jadwal perlu dikonfirmasi ulang oleh mentee." : undefined,
        fields: [...(enabled ? [{ name: "topic", label: "Topik sesi", maxLength: 200 }] : []), { name: "starts_at", label: "Tanggal dan jam pertemuan (WIB)", type: "datetime-local" },
            ...(enabled ? [{ name: "duration_minutes", label: "Durasi (menit)", type: "number", min: 15, max: 240 }, { name: "location", label: "Tempat pertemuan (isi jika tidak menggunakan tautan)", required: false, maxLength: 500 }] : []),
            { name: "meeting_url", label: enabled ? "Tautan pertemuan (isi jika tidak mengisi tempat)" : "Tautan pertemuan (opsional)", type: "url", required: false, maxLength: 2000 }], submitLabel: "Simpan jadwal" };
}
export function completeSession(meeting, enabled) {
    return { title: "Catat sesi terlaksana", action: "meeting_complete", id: meeting.id, extra: { schedule_version: meeting.schedule_version || 1 }, fields: [note("Ringkasan pembahasan"),
        ...(enabled ? [{ name: "task_title", label: "Tindak lanjut utama mentee", type: "textarea", maxLength: 1000 }, { name: "task_due_at", label: "Tenggat tindak lanjut (WIB)", type: "datetime-local" }] : [])], submitLabel: "Simpan catatan sesi" };
}
export function sessionActionForm(action, meeting, decision) {
    const common = { action, id: meeting.id, extra: { decision, schedule_version: meeting.schedule_version || 1, task_version: meeting.task_version || 0 } };
    if (action === "meeting_respond") return { ...common, title: decision === "confirmed" ? "Konfirmasi hadir" : "Minta perubahan jadwal", description: meeting.topic, fields: decision === "confirmed" ? [] : [note("Alasan dan usulan waktu pengganti")], consent: decision === "confirmed" ? "Saya bersedia hadir sesuai jadwal sesi ini." : undefined, submitLabel: decision === "confirmed" ? "Konfirmasi hadir" : "Kirim usulan" };
    if (action === "followup_submit") return { ...common, title: "Kirim hasil tindak lanjut", description: meeting.task_title, initial: { note: meeting.progress_note || "", result_url: meeting.result_url || "" }, fields: [note("Apa yang sudah dikerjakan dan apa kendalanya?"), { name: "result_url", label: "Tautan hasil (opsional)", type: "url", required: false, maxLength: 2000 }], submitLabel: "Kirim untuk ditinjau" };
    return { ...common, title: "Tinjau hasil mentee", description: meeting.task_title, fields: [{ name: "decision", label: "Keputusan", type: "select", options: [["completed", "Selesai"], ["revision", "Perlu perbaikan"]] }, note("Masukan untuk mentee")], submitLabel: "Simpan tinjauan" };
}
