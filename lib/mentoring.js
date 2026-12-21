import { supabase } from "@/lib/supabase";
import { MENTOR_SELECTION_OPEN, MENTOR_SELECTION_NOTICE } from "@/lib/mentoringAvailability.mjs";

export const STATUS = {
    pending: "Menunggu pemeriksaan", revision: "Perlu perbaikan", rejected: "Belum diterima", approved: "Mentor aktif",
    published: "Pendaftaran terbuka", closed: "Pendaftaran ditutup", archived: "Diarsipkan", applied: "Menunggu kurasi",
    accepted: "Diterima", waitlisted: "Daftar tunggu", active: "Aktif", completed: "Selesai", withdrawn: "Dibatalkan",
    submitted: "Menunggu mentor", reviewed: "Bukti diperiksa",
};
export function readableError(error) {
    const message = error?.message || "Terjadi kendala. Silakan coba lagi.";
    if (error?.code === "PGRST202" || /Could not find the function|schema cache/i.test(message)) return "Layanan mentoring sedang disiapkan. Pengelola perlu menyelesaikan pengaturan database sebelum layanan dapat digunakan.";
    if (error?.code === "anonymous_provider_disabled" || /Anonymous sign-ins are disabled/i.test(message)) return "Email Anda sudah tercatat. Penyimpanan mentoring sedang diaktifkan oleh pengelola. Anda tetap dapat membuka Talent Pool.";
    if (/rate limit/i.test(message)) return "Terlalu banyak permintaan. Tunggu beberapa saat sebelum mencoba lagi.";
    if (/Failed to fetch|NetworkError/i.test(message)) return "Koneksi terputus. Periksa internet dan coba muat ulang.";
    return message;
}
export async function loadMentoring() {
    const { data, error } = await supabase.rpc("mentoring_state");
    if (error) throw error;
    const experts = await supabase.rpc("mentoring_expert_state");
    if (experts.error) {
        if (experts.error.code !== "PGRST202" && !/Could not find the function/i.test(experts.error.message)) throw experts.error;
        const catalog = await supabase.from("alumni_profiles").select("id,nama,jabatan,tempat_kerja,deskripsi,foto_url,linkedin_url,industri,kategori,kota,angkatan").order("nama");
        if (catalog.error) throw catalog.error;
        Object.assign(data, { expertDirectoryAvailable: false, expertProfiles: catalog.data || [] });
    } else Object.assign(data, experts.data);
    const matching = await supabase.rpc("mentoring_match_state");
    if (matching.error) {
        if (matching.error.code === "PGRST202" || /Could not find the function/i.test(matching.error.message)) return { ...data, matchingAvailable: false, mentorRequests: [], mentorAvailability: [] };
        throw matching.error;
    }
    const dashboard = await supabase.rpc("mentoring_dashboard_state");
    if (dashboard.error) {
        if (dashboard.error.code === "PGRST202" || /Could not find the function/i.test(dashboard.error.message)) return { ...data, ...matching.data, dashboardAvailable: false, mentorMeetings: [], menteeProfiles: [] };
        throw dashboard.error;
    }
    return { ...data, ...matching.data, ...dashboard.data };
}
const MATCH_ACTIONS = new Set(["mentor_apply", "mentor_register", "mentor_request", "request_review", "request_withdraw", "request_complete"]);
const DASHBOARD_ACTIONS = new Set(["meeting_save", "meeting_complete", "meeting_cancel", "meeting_respond", "followup_submit", "followup_review"]);
export async function mentoringAction(action, id, payload = {}) {
    if (!MENTOR_SELECTION_OPEN && ["expert_request", "mentor_request"].includes(action)) throw new Error(MENTOR_SELECTION_NOTICE);
    if (action === "mentor_professional_register") {
        const result = await supabase.rpc("mentoring_register_professional", { p_data: payload, p_target: id || null });
        if (result.error?.code === "PGRST202") throw new Error("Pendaftaran mentor ringkas sedang diaktifkan oleh pengelola. Silakan coba lagi setelah aktivasi selesai.");
        if (result.error) throw result.error;
        return result.data;
    }
    const rpc = ["expert_request", "expert_link"].includes(action) ? "mentoring_expert_action" : DASHBOARD_ACTIONS.has(action) ? "mentoring_dashboard_action" : MATCH_ACTIONS.has(action) ? "mentoring_match_action" : "mentoring_action";
    const { data, error } = await supabase.rpc(rpc, { p_action: action, p_id: id || null, p_data: payload });
    if (error) throw error;
    return data;
}
export function isClosed(program) {
    return program.status !== "published" || Date.parse(program.deadline) <= Date.now() || program.applicant_count >= program.capacity;
}
export function safeLink(value) {
    try { const url = new URL(value); return ["https:", "http:"].includes(url.protocol) ? url.href : null; } catch { return null; }
}
export function formatDate(value) {
    return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(value)) + " WIB";
}
export function toWibInput(value) {
    if (!value) return "";
    return new Date(new Date(value).getTime() + 7 * 3600000).toISOString().slice(0, 16);
}
export function fromWibInput(value) { return value ? new Date(value + ":00+07:00").toISOString() : null; }

export async function uploadMentoringFile(file, userId, bucket = "mentoring-files") {
    if (!file?.size) return "";
    const mime = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
    if (!mime[file.type]) throw new Error("Gunakan berkas PDF, PNG, JPG, atau WebP.");
    if (file.size > (bucket === "mentoring-files" ? 2 : 5) * 1024 * 1024) throw new Error(bucket === "mentoring-files" ? "Ukuran lampiran maksimal 2 MB." : "Ukuran foto/CV maksimal 5 MB.");
    const path = `${userId}/${crypto.randomUUID()}.${mime[file.type]}`;
    const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type, upsert: false });
    if (error) throw error;
    return path;
}
export async function privateFileUrl(path) {
    const { data, error } = await supabase.storage.from("mentoring-files").createSignedUrl(path, 60);
    if (error) throw error;
    return data.signedUrl;
}
export function downloadAppreciation(item) {
    const esc = value => String(value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const html = `<!doctype html><html lang="id"><meta charset="utf-8"><title>Ringkasan penyelesaian Alumnova</title><style>body{font:16px/1.8 Arial;padding:50px;color:#0f172a}article{border:2px solid #2563eb;padding:40px}h1{color:#1d4ed8}small{color:#64748b}</style><article><p>ALUMNOVA · TALENT POOL</p><h1>Ringkasan Penyelesaian Mentoring</h1><h2>${esc(item.program_title)}</h2><p>Peserta: <strong>${esc(item.participant_name)}</strong><br>Mentor: <strong>${esc(item.mentor_name)}</strong></p><p>${esc(item.note)}</p><p>Diterbitkan: ${esc(formatDate(item.issued_at))}<br>ID catatan: ${esc(item.id)}</p><small>Catatan partisipasi dan penyelesaian proyek. Bukan sertifikasi kompetensi profesional.</small></article></html>`;
    const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = `Alumnova-Penyelesaian-${item.id}.html`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const ACTION_LABELS = { profile_save: "Profil diperbarui", mentor_apply: "Pendaftaran mentor", mentor_review: "Pemeriksaan mentor", program_save: "Program diajukan", program_review: "Program ditinjau", program_close: "Pendaftaran ditutup", enroll: "Pendaftaran peserta", curate: "Kurasi peserta", commit: "Konfirmasi komitmen", withdraw: "Pembatalan pendaftaran", submit: "Hasil proyek dikirim", review_submission: "Hasil proyek ditinjau", evidence_save: "Bukti portofolio disimpan", evidence_review: "Bukti portofolio diperiksa", question: "Pertanyaan dikirim", answer: "Jawaban mentor", evaluation: "Evaluasi program", attendance: "Kehadiran dicatat", appreciation: "Ringkasan penyelesaian diterbitkan", task_save: "Rencana diperbarui", task_delete: "Rencana dihapus" };
Object.assign(ACTION_LABELS, { mentor_register: "Mentor didaftarkan pengelola", mentor_request: "Mentor dipilih mentee", request_review: "Pengajuan mentor ditinjau", request_withdraw: "Pengajuan mentor dibatalkan", request_complete: "Pendampingan langsung selesai" });
Object.assign(ACTION_LABELS, { meeting_save: "Jadwal sesi disimpan", meeting_complete: "Sesi terlaksana dicatat", meeting_cancel: "Jadwal sesi dibatalkan" });
Object.assign(ACTION_LABELS, { meeting_respond: "Mentee merespons jadwal", followup_submit: "Hasil tindak lanjut dikirim", followup_review: "Hasil tindak lanjut ditinjau" });
Object.assign(ACTION_LABELS, { expert_request: "Expert dipilih mentee", expert_link: "Expert dihubungkan ke akun mentor" });
Object.assign(ACTION_LABELS, { expert_publish: "Profil expert diterbitkan saat mentor disetujui" });
