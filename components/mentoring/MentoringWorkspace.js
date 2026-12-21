"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { MENTOR_SELECTION_OPEN, MENTOR_SELECTION_NOTICE } from "@/lib/mentoringAvailability.mjs";
import TalentPoolNavigation from "@/components/TalentPoolNavigation";
import { loadMentoring, mentoringAction, readableError, STATUS, ACTION_LABELS, formatDate, fromWibInput, isClosed, safeLink, privateFileUrl, downloadAppreciation } from "@/lib/mentoring";
import AccountGate from "./AccountGate";
import GoogleAccountButton from "@/components/GoogleAccountButton";
import MentoringReminders from "./MentoringReminders";
import MentorMeetings from "./MentorMeetings";
import { ensureVisitorSession } from "@/lib/visitorSession";
import { useAccount } from "@/components/AccountProvider";
import { Dialog, ActionForm, ProfileForm, ProgramForm } from "./Forms";
import MentorDirectory from "./MentorDirectory";
import ExpertMentorAdmin from "./ExpertMentorAdmin";
import MentorRequests from "./MentorRequests";
import MentorForm from "./MentorForm";
import MentorDashboard from "./MentorDashboard";
import MenteeDashboard from "./MenteeDashboard";
import { SessionWorkflowContext } from "./SessionWorkflow";
import { scheduleSession, completeSession } from "@/lib/sessionForms";
import styles from "./Mentoring.module.css";

const text = (name, label, maxLength = 200) => ({ name, label, maxLength });
const area = (name, label, maxLength = 3000) => ({ name, label, type: "textarea", maxLength });
const select = (name, label, options) => ({ name, label, type: "select", options });
const urlField = { name: "url", label: "Tautan karya (opsional)", type: "url", required: false, maxLength: 2000 };
function Status({ value, label }) { return <span className={styles.status} data-status={value}>{label || STATUS[value] || value}</span>; }
function ExternalLink({ url, children }) { const href = safeLink(url); return href ? <a href={href} target="_blank" rel="noopener noreferrer" className={styles.link}>{children}</a> : null; }
function Empty({ children }) { return <div className={styles.empty}>{children}</div>; }

export default function MentoringWorkspace({ initialView = "overview", initialExpertId = "" }) {
    const { email, ready, leave, session } = useAccount();
    return <VisitorWorkspace key={`${email}:${session?.user?.id || "visitor"}:${!!session?.user?.is_anonymous}`} initialView={initialView} initialExpertId={initialExpertId} email={email} authReady={ready} leave={leave} />;
}

function VisitorWorkspace({ initialView, initialExpertId, email, authReady, leave }) {
    const [session, setSession] = useState(null);
    const [accessError, setAccessError] = useState("");
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        if (!authReady || !email) return;
        let active = true;
        ensureVisitorSession(email).then(next => {
            if (active) { setSession(next); setAccessError(""); }
        }).catch(err => { if (active) setAccessError(readableError(err)); });
        return () => { active = false; };
    }, [authReady, email, attempt]);
    if (!authReady || !email || !session) return <div className={styles.page}>
        <header className={styles.header}><p className={styles.eyebrow}>ALUMNOVA TALENT POOL</p><h1>Pengalaman menjadi peluang.</h1><p>Profil profesional, mentoring, dan karya yang tumbuh bersama.</p></header>
        <TalentPoolNavigation active="mentoring" />
        <div className={styles.workspace}>
            {!authReady ? <Empty>Memuat…</Empty> : !email ? <AccountGate /> : accessError ? <section className={styles.card}>
                <p className={styles.error} role="alert">{accessError}</p>
                <div className={styles.actions}><button className={styles.primary} onClick={() => { setAccessError(""); setAttempt(value => value + 1); }}>Coba lagi</button><Link href="/talent-pool" className={styles.link}>Kembali ke Talent Pool</Link></div>
            </section> : <Empty>Menyiapkan ruang mentoring…</Empty>}
        </div>
    </div>;
    return <Workspace key={`${session.user.id}:${initialExpertId}`} initialView={initialView} initialExpertId={initialExpertId} session={session} leave={leave} />;
}

function Workspace({ initialView, initialExpertId, session, leave }) {
    const [data, setData] = useState(null);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [busy, setBusy] = useState(false);
    const [view, setView] = useState(initialView);
    const [expertId, setExpertId] = useState(initialExpertId);
    const [modal, setModal] = useState(null);
    const [modalError, setModalError] = useState("");
    const [fileLink, setFileLink] = useState(null);
    const [search, setSearch] = useState("");
    const [programMentor, setProgramMentor] = useState("");
    const [reminderMeeting, setReminderMeeting] = useState("");
    const [syncError, setSyncError] = useState(false);
    const refreshVersion = useRef(0);

    const refresh = useCallback(async () => {
        const version = ++refreshVersion.current;
        const next = await loadMentoring();
        if (version === refreshVersion.current) { setData(next); setError(""); setSyncError(false); }
        return next;
    }, []);
    const invalidateRefresh = useCallback(() => { refreshVersion.current++; }, []);
    useEffect(() => {
        if (!session?.user?.id) return;
        let active = true;
        refresh().catch(err => { if (active) setError(readableError(err)); });
        const focus = () => { if (!document.hidden && !document.querySelector("dialog[open]")) refresh().catch(() => { if (active) setSyncError(true); }); };
        window.addEventListener("focus", focus);
        window.addEventListener("online", focus);
        document.addEventListener("visibilitychange", focus);
        const timer = setInterval(focus, 60000);
        return () => { active = false; invalidateRefresh(); clearInterval(timer); window.removeEventListener("focus", focus); window.removeEventListener("online", focus); document.removeEventListener("visibilitychange", focus); };
    }, [session?.user?.id, refresh, invalidateRefresh]);

    function open(config) { setModalError(""); setFileLink(null); setModal(config); }
    async function run(action, id, getPayload = async () => ({}), close = true) {
        if (busy) return;
        setBusy(true); setModalError(""); setError(""); setNotice("");
        let saved = false;
        try {
            const payload = await getPayload();
            if (action === "meeting_save") payload.starts_at = fromWibInput(payload.starts_at);
            if (action === "meeting_complete" && payload.task_due_at) payload.task_due_at = fromWibInput(payload.task_due_at);
            if (action === "expert_link") id = payload.mentor_id;
            await mentoringAction(action, id, payload); saved = true;
            if (close) setModal(null);
            await refresh(); setNotice("Perubahan berhasil disimpan.");
            if (action === "mentor_review" && payload.decision === "pass" && data.mentors.some(mentor => mentor.user_id === id && mentor.identity_checked && mentor.expertise_checked)) setNotice("Mentor disetujui. Profile Expert/Mentor sudah terbit dan mentor dapat dipilih mentee.");
            if (["mentor_request", "expert_request"].includes(action)) setView("mentorRequests");
            if (action === "profile_save" && expertId) setView("mentors");
        } catch (err) {
            const message = saved ? "Data sudah disimpan, tetapi tampilan belum diperbarui. Tekan Muat ulang." : readableError(err);
            if (modal && !saved) setModalError(message); else setError(message);
        } finally { setBusy(false); }
    }
    async function signOut() {
        try { await leave(); } catch (err) { setError(readableError(err)); }
    }
    async function showFile(path) {
        try { setFileLink(await privateFileUrl(path)); } catch (err) { setError(readableError(err)); }
    }
    const user = session?.user;
    const ready = user && data?.userId === user.id;
    const person = id => data?.people.find(p => p.user_id === id)?.nama || "Alumni";
    const programOf = enrollment => data.programs.find(p => p.id === enrollment.program_id);
    const sessionsOf = id => data.sessions.filter(s => s.program_id === id).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
    const ownMentor = ready && data.mentors.find(m => m.user_id === user.id);
    const mine = ready ? data.enrollments.filter(e => e.participant_id === user.id) : [];

    function mentorApplication() {
        open({ type: "mentor", title: "Daftar sebagai mentor", mentor: ownMentor });
    }
    function requestMentor(mentor) {
        if (!MENTOR_SELECTION_OPEN) { setNotice(MENTOR_SELECTION_NOTICE); return; }
        open({ title: "Ajukan pendampingan ke " + mentor.name, action: "expert_request", extra: { expert_id: String(mentor.id) },
            description: mentor.user_id ? "Mentor atau pengelola akan meninjau tujuan pendampingan Anda." : "Pengajuan diterima pengelola untuk mengonfirmasi kesediaan expert terlebih dahulu. Pantau status di dashboard Anda.",
            initial: { interest: mentor.matches[0] || data.profile?.bidang_minat?.[0] || "", goal: data.profile?.mentoring_goal || "" },
            fields: [text("interest", "Bidang atau minat yang ingin dikembangkan", 150), area("goal", "Tujuan dan hasil yang diharapkan", 2000), area("availability", "Waktu yang tersedia untuk pendampingan (WIB)", 500)],
            consent: "Saya bersedia berkomunikasi dengan mentor dan mengikuti kesepakatan pendampingan.", submitLabel: "Kirim pengajuan" });
    }
    function reviewMentorRequest(request, decision) {
        if (!request.mentor_id) {
            open({ title: "Tinjau pengajuan ke " + request.mentor_name, action: "request_review", id: request.id, extra: { decision: "rejected" },
                description: "Untuk menerima pengajuan, hubungkan expert ke akun mentor aktif melalui tab Pengelola terlebih dahulu. Jika expert belum bersedia, beri penjelasan kepada mentee.",
                fields: [area("note", "Alasan belum dapat menerima", 2000)], submitLabel: "Belum dapat menerima" });
            return;
        }
        if (decision && data.dashboardAvailable) {
            open({ title: `${decision === "accepted" ? "Terima" : "Tolak"} pengajuan ${request.participant_name || "mentee"}`, action: "request_review", id: request.id,
                extra: { decision }, description: request.goal,
                initial: { note: decision === "accepted" ? "Pendampingan diterima. Jadwal akan disepakati bersama." : "" },
                fields: [area("note", "Catatan untuk mentee", 2000)], submitLabel: decision === "accepted" ? "Terima mentee" : "Tolak pengajuan" });
            return;
        }
        open({ title: "Tinjau pengajuan " + (request.participant_name || "mentee"), action: "request_review", id: request.id,
            initial: { decision: decision || "accepted" },
            fields: [select("decision", "Keputusan", [["accepted", "Terima pendampingan"], ["rejected", "Belum dapat menerima"]]),
                area("note", "Catatan untuk mentee", 2000), { ...area("schedule_note", data.dashboardAvailable ? "Kesepakatan jadwal (opsional)" : "Kesepakatan jadwal (wajib jika diterima)", 1000), required: false },
                { name: "meeting_url", label: "Tautan pertemuan (opsional)", type: "url", required: false, maxLength: 2000 }], submitLabel: "Simpan keputusan" });
    }
    function scheduleMeeting(request, meeting) {
        open(scheduleSession(request, meeting, data.sessionWorkflowAvailable));
    }
    function linkExpert(expert, candidates) {
        open({ title: "Hubungkan akun: " + expert.nama, action: "expert_link", extra: { expert_id: String(expert.id), consent: true },
            fields: [select("mentor_id", "Akun mentor yang telah diverifikasi", [["", "Pilih akun mentor…"], ...candidates.map(mentor => [mentor.user_id, `${person(mentor.user_id)} · ${mentor.expertise}`])])],
            description: "Pastikan akun benar-benar milik expert ini. Hubungan akun tidak dapat ditimpa melalui halaman ini.",
            consent: "Saya telah memverifikasi identitas pemilik akun dan kesediaan expert menjadi mentor.", submitLabel: "Hubungkan akun" });
    }
    function completeMeeting(meeting) {
        open(completeSession(meeting, data.sessionWorkflowAvailable));
    }
    function cancelMeeting(meeting) {
        open({ title: "Batalkan jadwal sesi", action: "meeting_cancel", id: meeting.id, extra: { schedule_version: meeting.schedule_version || 1 }, description: formatDate(meeting.starts_at), fields: [], consent: "Batalkan sesi ini. Sesi tidak dihitung sebagai terlaksana." });
    }
    function finishMentoring(request) {
        open({ title: "Selesaikan pendampingan", action: "request_complete", id: request.id,
            fields: [area("note", "Hasil pendampingan dan tindak lanjut", 2000)], consent: "Pendampingan selesai. Jadwal yang belum terlaksana akan dibatalkan." });
    }
    function evidenceForm(item) {
        open({ title: item ? "Perbarui bukti portofolio" : "Tambah bukti portofolio", action: "evidence_save", id: item?.id, initial: item || {}, fields: [text("title", "Judul karya"), text("skill", "Kompetensi"), area("description", "Kontribusi dan hasil", 6000), urlField], upload: true, consent: "Saya memiliki izin membagikan bukti ini dan telah menghapus informasi rahasia." });
    }
    function review(action, id, title, options) {
        const mentor = action === "mentor_review" && data.mentors.find(item => item.user_id === id);
        if (mentor?.identity_checked && mentor?.expertise_checked) {
            if (!data.automaticExpertPublicationAvailable) { setError("Publikasi otomatis profil expert sedang diaktifkan. Persetujuan akhir dapat dilanjutkan setelah pengaturan selesai."); return; }
            const linked = data.expertProfiles.find(expert => expert.mentor_id === id);
            const legacy = data.expertProfiles.filter(expert => !expert.mentor_id);
            open({ title: "Persetujuan akhir mentor", action, id,
                description: linked ? `Persetujuan akan mengaktifkan mentor pada profil expert ${linked.nama} yang sudah terhubung.` : "Jika disetujui, profil profesional otomatis diterbitkan dan mentor langsung bisa dipilih mentee. Bila orang ini sudah tercantum di direktori, pilih profil lamanya di bawah.",
                fields: [select("decision", "Keputusan", [["pass", "Setujui & terbitkan profil"], ["revision", "Minta perbaikan"], ["rejected", "Belum diterima"]]),
                    ...(!linked && legacy.length ? [{ ...select("existing_expert_id", "Profil expert (untuk keputusan Setujui)", [["", "Buat profil otomatis dari data mentor"], ...legacy.map(expert => [String(expert.id), [expert.nama, expert.jabatan, expert.angkatan].filter(Boolean).join(" · ")])]), required: false }] : []),
                    area("note", "Dasar keputusan dan tindak lanjut")], submitLabel: "Simpan keputusan" });
            return;
        }
        open({ title, action, id, fields: [select("decision", "Keputusan", options), area("note", "Dasar keputusan dan tindak lanjut")] });
    }
    function commitment(enrollment) {
        open({ title: "Konfirmasi komitmen saya", action: "commit", id: enrollment.id, description: "Konfirmasi ini hanya mewakili akun Anda. Program aktif setelah mentor dan peserta sama-sama menyetujui jadwal serta beban kerja.", fields: [{ name: "hours", label: "Alokasi waktu per minggu (jam)", type: "number", min: 1, max: 40, defaultValue: 2 }, area("note", "Kesepakatan jadwal, tugas, dan cara memberi kabar", 1500)], consent: "Saya menyetujui jadwal webinar dan bersedia menjalankan tugas serta peninjauan yang disepakati." });
    }

    function sessionList(programId, project) {
        return <div className={styles.sessions}>{sessionsOf(programId).map(s => <div key={s.id} className={styles.session}>
            <div><strong>{s.title}</strong><p>{formatDate(s.starts_at)} · {s.minutes} menit · Q&A {s.qa_minutes} menit</p>
                {s.meeting_url && <ExternalLink url={s.meeting_url}>Buka pertemuan</ExternalLink>}
                {project && data.attendance.some(a => a.session_id === s.id && a.enrollment_id === project.enrollment_id) && <p className={styles.muted}>Kehadiran: {data.attendance.find(a => a.session_id === s.id && a.enrollment_id === project.enrollment_id).present ? "Hadir" : "Tidak hadir"}</p>}
            </div>
            {project && (data.isAdmin || data.programs.find(p => p.id === programId)?.mentor_id === user.id) && <button className={styles.secondary} disabled={busy || Date.parse(s.starts_at) > Date.now()} onClick={() => open({ title: `Kehadiran: ${s.title}`, action: "attendance", id: project.id, extra: { session_id: s.id }, fields: [select("present", "Kehadiran peserta", [["true", "Hadir"], ["false", "Tidak hadir"]]), { ...area("note", "Catatan", 1000), required: false }] })}>Catat kehadiran</button>}
        </div>)}</div>;
    }

    function programCard(program) {
        const enrolled = mine.find(e => e.program_id === program.id);
        return <article key={program.id} className={styles.card}>
            <div className={styles.sectionHead}><span className={styles.eyebrow}>{program.skill}</span><Status value={program.status} label={isClosed(program) && program.status === "published" ? "Pendaftaran ditutup" : undefined} /></div>
            <h3>{program.title}</h3><p className={styles.muted}>Mentor: {person(program.mentor_id)} · {program.weeks} minggu</p>
            <p>{program.audience}</p><div className={styles.facts}><span>{program.applicant_count}/{program.capacity} pendaftar</span><span>Tenggat {formatDate(program.deadline)}</span></div>
            <details><summary>Studi kasus, proyek, dan jadwal</summary><dl>{[["Masalah", program.problem], ["Lingkup", program.scope], ["Hasil akhir", program.deliverable], ["Kriteria", program.rubric]].map(([label, content]) => <div key={label}><dt>{label}</dt><dd>{content}</dd></div>)}</dl>{sessionList(program.id)}</details>
            {program.review_note && (data.isAdmin || program.mentor_id === user.id) && <p className={styles.notice}>Catatan pengelola: {program.review_note}</p>}
            <div className={styles.actions}>
                {enrolled ? <button className={styles.secondary} onClick={() => setView("enrollments")}>Lihat pendaftaran saya</button> : program.mentor_id !== user.id && !isClosed(program) && <button className={styles.primary} disabled={busy} onClick={() => data.profile ? open({ title: `Daftar: ${program.title}`, action: "enroll", id: program.id, fields: [area("goal", "Tujuan dan kesiapan mengikuti program", 1500)], initial: { goal: data.profile.mentoring_goal }, consent: "Saya bersedia mengikuti jadwal dan mengerjakan proyek. Pendaftaran akan melalui kurasi." }) : setView("profile")}>{data.profile ? "Ajukan keikutsertaan" : "Lengkapi profil untuk mendaftar"}</button>}
                {program.mentor_id === user.id && ["pending", "revision"].includes(program.status) && <button className={styles.secondary} onClick={() => open({ type: "program", title: "Perbarui program", program })}>Edit program</button>}
                {(program.mentor_id === user.id || data.isAdmin) && program.status === "published" && <button className={styles.secondary} onClick={() => open({ title: "Tutup pendaftaran", action: "program_close", id: program.id, description: "Pendaftaran baru akan dihentikan agar pengelola dapat memulai kurasi.", fields: [], consent: "Tutup pendaftaran program ini.", submitLabel: "Tutup pendaftaran" })}>Tutup pendaftaran</button>}
                {data.isAdmin && ["pending", "revision"].includes(program.status) && <button className={styles.primary} onClick={() => review("program_review", program.id, "Tinjau program", [["published", "Setujui dan publikasikan"], ["revision", "Minta perbaikan"]])}>Tinjau program</button>}
            </div>
        </article>;
    }

    function enrollmentCard(enrollment) {
        const program = programOf(enrollment); if (!program) return null;
        const canConfirm = enrollment.status === "accepted" && ((enrollment.participant_id === user.id && !enrollment.participant_confirmed) || (program.mentor_id === user.id && !enrollment.mentor_confirmed));
        return <article className={styles.card} key={enrollment.id}>
            <div className={styles.sectionHead}><h3>{program.title}</h3><Status value={enrollment.status} /></div>
            <p className={styles.muted}>Peserta: {person(enrollment.participant_id)} · Mentor: {person(program.mentor_id)}</p><p>{enrollment.goal}</p>
            {enrollment.curation_note && <p className={styles.notice}>Kurasi: {enrollment.curation_note}</p>}
            {["accepted", "active", "completed"].includes(enrollment.status) && <div className={styles.facts}><span>Mentor: {enrollment.mentor_confirmed ? `setuju · ${enrollment.mentor_hours} jam/minggu` : "menunggu konfirmasi"}</span><span>Peserta: {enrollment.participant_confirmed ? `setuju · ${enrollment.participant_hours} jam/minggu` : "menunggu konfirmasi"}</span></div>}
            {enrollment.mentor_note && <p className={styles.muted}>Kesepakatan mentor: {enrollment.mentor_note}</p>}{enrollment.participant_note && <p className={styles.muted}>Kesepakatan peserta: {enrollment.participant_note}</p>}
            <div className={styles.actions}>
                {canConfirm && <button className={styles.primary} onClick={() => commitment(enrollment)}>Konfirmasi komitmen saya</button>}
                {["active", "completed"].includes(enrollment.status) && <button className={styles.primary} onClick={() => setView("projects")}>Buka proyek & webinar</button>}
                {data.isAdmin && ["applied", "waitlisted"].includes(enrollment.status) && <button className={styles.secondary} disabled={!isClosed(program)} onClick={() => review("curate", enrollment.id, "Kurasi peserta", [["accepted", "Terima untuk kesepakatan"], ["waitlisted", "Daftar tunggu"], ["rejected", "Belum diterima"]])}>Kurasi peserta</button>}
                {enrollment.participant_id === user.id && ["applied", "accepted", "waitlisted"].includes(enrollment.status) && <button className={styles.link} onClick={() => open({ title: "Batalkan pendaftaran", action: "withdraw", id: enrollment.id, description: "Pendaftaran ini akan ditandai dibatalkan. Hubungi pengelola jika ingin mengikuti cohort berikutnya.", fields: [], consent: "Saya ingin membatalkan pendaftaran ini." })}>Batalkan</button>}
            </div>
        </article>;
    }

    function projectCard(project) {
        const enrollment = data.enrollments.find(e => e.id === project.enrollment_id); const program = programOf(enrollment);
        const milestones = data.milestones.filter(m => m.project_id === project.id).sort((a, b) => a.position - b.position);
        const isParticipant = enrollment.participant_id === user.id, isMentor = program.mentor_id === user.id;
        const appreciation = data.appreciations.find(a => a.project_id === project.id);
        return <article key={project.id} className={styles.card}>
            <div className={styles.sectionHead}><div><span className={styles.eyebrow}>PROYEK MENTORING</span><h3>{program.title}</h3></div><Status value={project.status} /></div>
            <p className={styles.muted}>Peserta: {person(enrollment.participant_id)} · Mentor: {person(program.mentor_id)}</p><p>{program.deliverable}</p>
            <div className={styles.milestones}>{milestones.map((milestone, index) => {
                const submissions = data.submissions.filter(s => s.milestone_id === milestone.id).sort((a, b) => a.version - b.version);
                return <section key={milestone.id} className={styles.milestone}>
                    <span className={styles.eyebrow}>TAHAP {milestone.position}</span><h4>{milestone.title}</h4><p className={styles.muted}>{formatDate(milestone.due_at)}</p><Status value={milestone.status} label={milestone.status === "accepted" ? "Hasil diterima" : undefined} />
                    {submissions.length > 0 && <details><summary>{submissions.length} versi hasil & umpan balik</summary>{submissions.map(submission => { const feedback = data.reviews.find(r => r.submission_id === submission.id); return <div className={styles.submission} key={submission.id}>
                        <strong>Versi {submission.version}</strong><p>{submission.result}</p><p className={styles.muted}>Refleksi: {submission.reflection}</p><ExternalLink url={submission.url}>Lihat karya</ExternalLink>
                        {submission.file_path && <button className={styles.link} onClick={() => showFile(submission.file_path)}>Buka lampiran</button>}
                        {feedback && <blockquote><strong>Mentor: {feedback.decision === "accepted" ? "Diterima" : "Perlu perbaikan"}</strong><p>{feedback.note}</p><p>{feedback.rubric}</p></blockquote>}
                    </div>; })}</details>}
                    {isParticipant && ["pending", "revision"].includes(milestone.status) && (index === 0 || milestones[index - 1].status === "accepted") && <button className={styles.primary} disabled={busy} onClick={() => open({ title: `Kirim hasil: ${milestone.title}`, action: "submit", id: milestone.id, fields: [area("result", "Hasil pekerjaan", 6000), area("reflection", "Refleksi dan pembelajaran"), urlField], upload: true, consent: "Saya memiliki izin membagikan hasil ini dan sudah menghapus data rahasia." })}>{milestone.status === "revision" ? "Kirim perbaikan" : "Kirim hasil"}</button>}
                    {isMentor && milestone.status === "submitted" && <button className={styles.primary} onClick={() => open({ title: "Tinjau hasil peserta", action: "review_submission", id: milestone.id, fields: [select("decision", "Keputusan", [["revision", "Minta perbaikan"], ["accepted", "Terima hasil"]]), area("note", "Umpan balik yang dapat ditindaklanjuti"), area("rubric", "Penilaian sesuai kriteria program", 2000)] })}>Beri umpan balik</button>}
                </section>;
            })}</div>
            <h4>Jadwal webinar</h4>{sessionList(program.id, project)}
            <div className={styles.sectionHead}><h4>Diskusi proyek</h4>{isParticipant && <button className={styles.secondary} onClick={() => open({ title: "Pertanyaan untuk mentor", action: "question", id: project.id, fields: [area("question", "Pertanyaan", 2000)] })}>Ajukan pertanyaan</button>}</div>
            {data.questions.filter(q => q.project_id === project.id).map(q => <div key={q.id} className={styles.submission}><p>{q.question}</p>{q.answer ? <blockquote>{q.answer}</blockquote> : <p className={styles.muted}>Menunggu jawaban mentor.</p>}{isMentor && <button className={styles.link} onClick={() => open({ title: "Jawab pertanyaan", action: "answer", id: q.id, initial: { answer: q.answer }, fields: [area("answer", "Jawaban mentor")] })}>{q.answer ? "Perbarui jawaban" : "Jawab"}</button>}</div>)}
            {project.status === "completed" && <section className={styles.notice}><h4>Evaluasi & penyelesaian</h4><p>Hasil proyek sudah diterima. Lengkapi evaluasi dan kehadiran sebelum pengelola menerbitkan ringkasan penyelesaian.</p><div className={styles.actions}>
                {(isMentor || isParticipant) && <button className={styles.secondary} onClick={() => open({ title: "Evaluasi akhir program", action: "evaluation", id: project.id, initial: data.evaluations.find(e => e.enrollment_id === enrollment.id && e.author_id === user.id) || {}, fields: [select("rating", "Penilaian pengalaman", [[5, "5 — Sangat baik"], [4, "4 — Baik"], [3, "3 — Cukup"], [2, "2 — Perlu perbaikan"], [1, "1 — Kurang"]]), area("reflection", "Pembelajaran dan masukan")] })}>Isi / perbarui evaluasi saya</button>}
                {data.isAdmin && !appreciation && <button className={styles.primary} onClick={() => open({ title: "Terbitkan ringkasan penyelesaian", action: "appreciation", id: project.id, description: "Sistem memeriksa komitmen, empat tahap proyek, evaluasi kedua pihak, serta kehadiran sesi awal dan akhir. Ringkasan ini bukan sertifikasi kompetensi.", fields: [area("note", "Catatan penyelesaian dan kontribusi")], consent: "Saya sudah memeriksa partisipasi serta hasil program." })}>Periksa & terbitkan</button>}
                {appreciation && <button className={styles.primary} onClick={() => downloadAppreciation(appreciation)}>Unduh ringkasan penyelesaian</button>}
            </div>{data.evaluations.filter(e => e.enrollment_id === enrollment.id).map(e => <p key={e.author_id} className={styles.muted}>Evaluasi {person(e.author_id)}: {e.rating}/5 — {e.reflection}</p>)}</section>}
        </article>;
    }

    function content() {
        if (view === "reminders") {
            const meeting = data.mentorMeetings?.find(item => item.id === reminderMeeting);
            const request = data.mentorRequests?.find(item => item.id === meeting?.request_id);
            return <><h2>Pengingat mentoring</h2><MentoringReminders data={data} userId={user.id} onOpen={openReminder} full />
                {meeting && <section aria-label="Detail sesi pengingat"><h3>Detail sesi</h3><MentorMeetings meetings={[meeting]} manage={request?.status === "accepted" && (request?.mentor_id === user.id || data.isAdmin)} busy={busy} onEdit={item => scheduleMeeting(request, item)} onComplete={completeMeeting} onCancel={cancelMeeting} /></section>}</>;
        }
        if (view === "overview" && ownMentor?.status === "approved") return <MentorDashboard data={data} mentor={ownMentor} userId={user.id} busy={busy}
            onReview={reviewMentorRequest} onSchedule={scheduleMeeting} onMeetingComplete={completeMeeting} onMeetingCancel={cancelMeeting} onFinish={finishMentoring} />;
        if (view === "mentors") return <MentorDirectory data={data} userId={user.id} busy={busy} expertId={expertId} onClearExpert={() => setExpertId("")}
            onProfile={() => setView("profile")} onRequests={() => setView("mentorRequests")} onRequest={requestMentor}
            onApply={mentorApplication} onPrograms={id => { setProgramMentor(id); setSearch(""); setView("programs"); }} />;
        if (view === "mentorRequests") return <MentorRequests selectionOpen={MENTOR_SELECTION_OPEN} data={data} userId={user.id} busy={busy} onFind={() => setView("mentors")} onReview={reviewMentorRequest}
            onWithdraw={request => open({ title: "Batalkan pengajuan mentor", action: "request_withdraw", id: request.id, fields: [], consent: "Saya ingin membatalkan pengajuan atau pendampingan ini." })}
            onComplete={finishMentoring} onSchedule={scheduleMeeting} onMeetingComplete={completeMeeting} onMeetingCancel={cancelMeeting} onManage={() => setView("admin")} />;
        if (view === "profile") return <section className={styles.card}><h2>Profil Talent Pool saya</h2><ProfileForm key={data.profile?.updated_at || "new"} profile={data.profile} user={user} busy={busy} error={error} onSave={payload => run("profile_save", null, payload, false)} /></section>;
        if (view === "overview" || view === "mentee") return <MenteeDashboard selectionOpen={MENTOR_SELECTION_OPEN} data={data} userId={user.id} onFind={() => setView("mentors")} onRequests={() => setView("mentorRequests")} />;
        if (view === "programs") return <>
            <div className={styles.sectionHead}><div><h2>Program & mentor</h2><p className={styles.muted}>Pilih program berdasarkan tujuan, jadwal, dan kesiapan Anda.</p></div><div className={styles.actions}>{ownMentor?.status === "approved" ? <button className={styles.primary} onClick={() => open({ type: "program", title: "Susun program mentoring" })}>Buat program</button> : <button className={styles.secondary} onClick={mentorApplication}>{ownMentor ? "Perbarui pendaftaran mentor" : "Daftar sebagai mentor"}</button>}</div></div>
            {ownMentor && <div className={styles.notice}><Status value={ownMentor.status} /><p>{ownMentor.review_note || "Pendaftaran mentor Anda akan ditinjau pengelola."}</p></div>}
            {programMentor && <p className={styles.notice}>Program mentor: {person(programMentor)}. <button className={styles.link} onClick={() => setProgramMentor("")}>Tampilkan semua mentor</button></p>}
            <label className={styles.search}>Cari program<input value={search} onChange={event => setSearch(event.target.value)} placeholder="Judul, kompetensi, atau sasaran…" /></label>
            <div className={styles.grid}>{data.programs.filter(p => (!programMentor || p.mentor_id === programMentor) && `${p.title} ${p.skill} ${p.audience}`.toLowerCase().includes(search.toLowerCase())).map(programCard)}</div>
            {!data.programs.length && <Empty>Belum ada program. Mentor yang sudah disetujui dapat mengajukan program pertama.</Empty>}
            <button className={styles.secondary} onClick={() => setView("mentors")}>Lihat direktori mentor →</button>
        </>;
        if (view === "enrollments") return <><h2>Pendaftaran & komitmen</h2>{!data.enrollments.length && <Empty>Belum ada pendaftaran. Mulai dari Program & mentor.</Empty>}{data.enrollments.map(enrollmentCard)}</>;
        if (view === "projects") return <><h2>Proyek & webinar</h2>{!data.projects.length && <Empty>Proyek muncul setelah pendaftaran diterima dan komitmen dikonfirmasi oleh mentor serta peserta.</Empty>}{data.projects.map(projectCard)}</>;
        if (view === "evidence") return <><div className={styles.sectionHead}><h2>Portofolio saya</h2><button className={styles.primary} onClick={() => evidenceForm()}>Tambah bukti</button></div><p className={styles.muted}>Bukti disimpan privat untuk Anda dan pengelola. Lampiran hasil proyek juga dapat diakses mentor yang ditugaskan.</p>{data.evidence.filter(e => e.owner_id === user.id).map(e => <article className={styles.card} key={e.id}><div className={styles.sectionHead}><h3>{e.title}</h3><Status value={e.status} /></div><span className={styles.eyebrow}>{e.skill}</span><p>{e.description}</p>{e.review_note && <blockquote>{e.review_note}</blockquote>}<div className={styles.actions}><ExternalLink url={e.url}>Lihat karya</ExternalLink>{e.file_path && <button className={styles.link} onClick={() => showFile(e.file_path)}>Buka lampiran</button>}<button className={styles.secondary} onClick={() => evidenceForm(e)}>Perbarui bukti</button></div></article>)}{!data.evidence.some(e => e.owner_id === user.id) && <Empty>Tambahkan pengalaman, karya, atau hasil proyek sebagai bukti pengembangan Anda.</Empty>}</>;
        if (view === "plan") return <><div className={styles.sectionHead}><h2>Rencana pengembangan</h2><button className={styles.primary} onClick={() => open({ title: "Tambah langkah", action: "task_save", fields: [text("title", "Langkah pengembangan", 300)] })}>Tambah langkah</button></div><section className={styles.card}>{data.tasks.map(task => <div key={task.id} className={styles.task}><label className={styles.check}><input type="checkbox" checked={task.done} disabled={busy} onChange={event => run("task_save", task.id, async () => ({ title: task.title, done: event.target.checked }), false)} /><span>{task.title}</span></label><button className={styles.link} onClick={() => open({ title: "Hapus langkah", action: "task_delete", id: task.id, fields: [], description: task.title, consent: "Hapus langkah ini dari rencana saya." })}>Hapus</button></div>)}{!data.tasks.length && <Empty>Susun langkah kecil untuk mencapai tujuan karier Anda.</Empty>}</section></>;
        if (view === "admin" && data.isAdmin) return <>
            <ExpertMentorAdmin data={data} busy={busy} onLink={linkExpert} />
            <h2>Pengelolaan mentoring</h2><div className={styles.actions}><button className={styles.primary} disabled={!data.matchingAvailable} onClick={() => open({ type: "mentor", admin: true, title: "Daftarkan mentor dari Talent Pool" })}>Daftarkan mentor</button><button className={styles.secondary} onClick={() => setView("mentorRequests")}>Tinjau pengajuan mentor</button></div>{!data.matchingAvailable && <p className={styles.notice}>Aktifkan migrasi pemilihan mentor untuk menerima pengajuan langsung dan mendaftarkan mentor dari Talent Pool.</p>}<p className={styles.muted}>Keputusan dicatat atas akun Anda. Persetujuan mentor dan peserta tetap diberikan oleh masing-masing pemilik akun.</p>
            <h3>Pendaftaran mentor</h3>{data.mentors.filter(m => m.status === "pending").map(m => <article className={styles.card} key={m.user_id}><div className={styles.sectionHead}><h3>{person(m.user_id)}</h3><Status value={m.status} /></div><p>{m.expertise} — {m.experience}</p>{m.registration_source === "admin" && <p className={styles.muted}>Didaftarkan oleh pengelola dengan persetujuan mentor.</p>}<p>{m.availability}</p><ExternalLink url={m.evidence_url}>Bukti profesional</ExternalLink><p className={styles.muted}>Tahap: {!m.identity_checked ? "Pemeriksaan identitas alumni" : !m.expertise_checked ? "Peninjauan pengalaman dan keahlian" : "Persetujuan aktivasi mentor"}</p><button className={styles.primary} onClick={() => review("mentor_review", m.user_id, "Tinjau pendaftaran mentor", [["pass", m.identity_checked && m.expertise_checked ? "Setujui aktivasi" : "Lulus tahap pemeriksaan"], ["revision", "Minta perbaikan"], ["rejected", "Belum diterima"]])}>Tinjau tahap ini</button></article>)}
            <h3>Program menunggu tinjauan</h3>{data.programs.filter(p => ["pending", "revision"].includes(p.status)).map(programCard)}
            <h3>Kurasi peserta</h3>{data.enrollments.filter(e => ["applied", "waitlisted"].includes(e.status)).map(enrollmentCard)}
            <h3>Pemeriksaan bukti</h3>{data.evidence.filter(e => e.status !== "reviewed").map(e => <article key={e.id} className={styles.card}><h4>{e.title}</h4><p className={styles.muted}>{person(e.owner_id)} · {e.skill}</p><p>{e.description}</p><div className={styles.actions}><ExternalLink url={e.url}>Lihat karya</ExternalLink>{e.file_path && <button className={styles.link} onClick={() => showFile(e.file_path)}>Buka lampiran privat</button>}<button className={styles.secondary} onClick={() => review("evidence_review", e.id, "Periksa bukti portofolio", [["reviewed", "Bukti diperiksa"], ["revision", "Minta perbaikan"]])}>Periksa bukti</button></div></article>)}
            <h3>Penyelesaian program</h3>{data.projects.filter(p => p.status === "completed").map(projectCard)}
            <details><summary>Riwayat 50 tindakan terakhir</summary>{data.audit.map(item => <p key={item.id} className={styles.muted}>{formatDate(item.created_at)} · {person(item.actor_id)} · {ACTION_LABELS[item.action] || "Tindakan mentoring"}{item.details?.note ? ` — ${item.details.note}` : ""}</p>)}</details>
        </>;
        return null;
    }

    function openReminder(item) { setReminderMeeting(item.meetingId || ""); setView(item.view); }
    const tabs = [["overview", ownMentor?.status === "approved" ? "Dashboard Mentor" : "Dashboard Mentee"], ["reminders", "Pengingat"], ["mentors", "Cari mentor"], ["mentorRequests", "Pengajuan mentor"], ["programs", "Program & mentor"], ["enrollments", "Pendaftaran"], ["projects", "Proyek & webinar"], ["evidence", "Portofolio"], ["plan", "Rencana saya"], ["profile", "Profil saya"]];
    if (ownMentor?.status === "approved") tabs.splice(1, 0, ["mentee", "Pendampingan saya"]);
    if (ready && data.isAdmin) tabs.push(["admin", "Pengelola"]);
    return <SessionWorkflowContext.Provider value={{ available: data?.sessionWorkflowAvailable, userId: user.id, isAdmin: data?.isAdmin, requests: data?.mentorRequests || [], busy, open }}><div className={styles.page}>
        <header className={styles.header}><p className={styles.eyebrow}>ALUMNOVA TALENT POOL</p><h1>Pengalaman menjadi peluang.</h1><p>Profil profesional, mentoring, dan karya yang tumbuh bersama.</p></header>
        <TalentPoolNavigation active="mentoring" />
        <main className={styles.workspace}>
            {error && <p className={styles.error} role="alert">{error}</p>}
            {<>
                <div className={styles.accountBar}><div><strong>{data?.profile?.nama || user.email}</strong><span>{user.email}</span>{user.is_anonymous && <p className={styles.muted}>Hubungkan Google dari perangkat ini agar riwayat dapat dibuka kembali. Tanpa itu, keluar atau menghapus data browser mengakhiri akses.</p>}<GoogleAccountButton /></div><div className={styles.actions}><button className={styles.secondary} disabled={busy} onClick={() => refresh().catch(err => setError(readableError(err)))}>Muat ulang</button><button className={styles.link} disabled={busy} onClick={() => user.is_anonymous ? open({ type: "leave", title: "Keluar dari akses pengunjung?" }) : signOut()}>Keluar</button></div></div>
                {syncError && <p className={styles.notice} role="status">Koneksi terputus atau pembaruan belum berhasil. Data terakhir masih ditampilkan; tekan Muat ulang setelah terhubung.</p>}
                {notice && <p className={styles.success} role="status">{notice}</p>}
                {fileLink && <div className={styles.notice}><a href={fileLink} target="_blank" rel="noopener noreferrer">Buka / unduh lampiran privat</a><span> · Tautan berlaku 60 detik.</span><button className={styles.link} onClick={() => setFileLink(null)}>Tutup</button></div>}
                {ready ? <><nav className={styles.tabs} aria-label="Ruang mentoring">{tabs.map(([key, label]) => <button key={key} onClick={() => { setView(key); setError(""); setNotice(""); }} aria-current={view === key ? "page" : undefined}>{label}</button>)}</nav>
                    {!data.profile && view !== "profile" && <div className={styles.notice}>Lengkapi profil Talent Pool untuk mengajukan pendampingan atau mendaftar program. Calon mentor dapat langsung memilih Daftar sebagai mentor. <button className={styles.link} onClick={() => setView("profile")}>Isi profil saya →</button></div>}
                    {["overview", "mentee"].includes(view) && <MentoringReminders data={data} userId={user.id} onOpen={openReminder} />}
                    {content()}
                </> : !error && <Empty>Memuat data mentoring…</Empty>}
            </>}
            <p className={styles.footerNote}><Link href="/talent-pool">Kembali ke direktori talenta</Link> · <Link href="/talent-pool/mentoring/akun-uji">Coba Akun Uji mentor & mentee</Link> · Jadwal dalam WIB. Dashboard diperbarui setiap menit saat terlihat dan ketika dibuka kembali.</p>
        </main>
        {modal?.type === "leave" && <Dialog title={modal.title} onClose={() => setModal(null)} busy={busy}><p>Akun pengunjung ini belum terhubung ke Google. Setelah keluar, memasukkan email yang sama tidak akan mengembalikan riwayat. Hubungkan Google terlebih dahulu untuk menyimpannya.</p><GoogleAccountButton /><div className={styles.actions}><button className={styles.secondary} onClick={() => setModal(null)}>Tetap di akun ini</button><button className={styles.link} onClick={signOut}>Keluar dari perangkat ini</button></div></Dialog>}
        {ready && modal && modal.type !== "leave" && <Dialog title={modal.title} onClose={() => { setModal(null); setModalError(""); }} busy={busy}>
            {modal.type === "mentor" ? <MentorForm initial={modal.mentor} profile={modal.admin ? null : data.profile || { nama: user.user_metadata?.full_name || "" }} candidates={modal.admin ? data.people.filter(person => !data.mentors.some(mentor => mentor.user_id === person.user_id && mentor.status === "approved")) : null} busy={busy} error={modalError} onSave={(target, payload) => run("mentor_professional_register", target, payload)} /> : modal.type === "program" ? <ProgramForm program={modal.program} sessions={modal.program ? sessionsOf(modal.program.id) : []} busy={busy} error={modalError} onSave={payload => run("program_save", modal.program?.id, payload)} /> : <ActionForm config={modal} userId={user.id} busy={busy} error={modalError} onSubmit={payload => run(modal.action, modal.id, payload)} />}
        </Dialog>}
    </div></SessionWorkflowContext.Provider>;
}
