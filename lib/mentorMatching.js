import { BIDANG_MINAT_OPTIONS } from "./bidangMinat.js";

const aliases = [
    ["ppic", "production planning", "inventory control"],
    ["lean", "continuous improvement", "kaizen"],
    ["supply chain", "logistics", "logistik"],
    ["quality assurance", "quality control", "qa", "qc"],
    ["procurement", "purchasing", "pengadaan"],
    ["manufacturing", "production engineering", "produksi"],
    ["maintenance", "reliability", "pemeliharaan"],
    ["ergonomi", "ergonomics", "k3", "keselamatan kerja"],
    ["project management", "manajemen proyek"],
    ["business development", "pengembangan bisnis"],
    ["human capital", "human resources", "hr", "hrd", "sdm"],
    ["data analyst", "data analytics", "business intelligence", "analisis data"],
    [],
];
export const normalizeMentorText = value => String(value || "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export function mentorMatchesInterest(mentor, interest) {
    const label = normalizeMentorText(interest);
    if (!label) return false;
    if ((mentor.specialties || []).some(value => normalizeMentorText(value) === label)) return true;
    const index = BIDANG_MINAT_OPTIONS.findIndex(option => normalizeMentorText(option.label) === label);
    const terms = [interest, ...(aliases[index] || [])].map(normalizeMentorText).filter(Boolean);
    const expertise = ` ${normalizeMentorText(mentor.expertise)} `;
    return terms.some(term => expertise.includes(` ${term} `));
}

export function findMentors({ mentors, people, availability, interests = [], query = "", field = "", availableOnly = false }) {
    const search = normalizeMentorText(query);
    return mentors.filter(mentor => mentor.status === "approved").map(mentor => {
        const person = people.find(person => person.user_id === mentor.user_id);
        const occupied = availability.find(item => item.mentor_id === mentor.user_id)?.occupied;
        const slots = Number.isInteger(occupied) ? Math.max(0, mentor.capacity - occupied) : null;
        return { ...mentor, name: person?.nama || "Mentor Alumnova", photo: person?.foto_url || "", occupied, slots,
            matches: [...new Set(interests)].filter(interest => mentorMatchesInterest(mentor, interest)) };
    }).filter(mentor => (!field || mentorMatchesInterest(mentor, field)) && (!availableOnly || mentor.slots > 0)
        && (!search || normalizeMentorText(`${mentor.name} ${mentor.expertise} ${mentor.experience} ${(mentor.specialties || []).join(" ")}`).includes(search)))
        .sort((a, b) => b.matches.length - a.matches.length || Number(b.slots > 0) - Number(a.slots > 0) || a.name.localeCompare(b.name, "id"));
}

// The curated catalog determines who appears. Account data supplies availability only after explicit linking.
export function findExpertMentors({ experts = [], mentors = [], availability = [], interests = [], query = "", field = "", availableOnly = false, expertId = "" }) {
    const search = normalizeMentorText(query);
    return experts.map(expert => {
        const account = expert.mentor_active ? mentors.find(mentor => mentor.user_id === expert.mentor_id && mentor.status === "approved") : null;
        const occupied = account ? availability.find(item => item.mentor_id === account.user_id)?.occupied : null;
        const specialties = account?.specialties || [];
        const expertise = [expert.jabatan, expert.industri, account?.expertise].filter(Boolean).join(" · ");
        const experience = expert.deskripsi || account?.experience || "";
        const candidate = { ...expert, user_id: expert.mentor_id, name: expert.nama, expertise, experience, specialties,
            availability: account?.availability || "Kesediaan dan jadwal dikonfirmasi pengelola.",
            slots: account && Number.isInteger(occupied) ? Math.max(0, account.capacity - occupied) : null,
            inactive: !!expert.mentor_id && !account };
        return { ...candidate, matches: [...new Set(interests)].filter(interest => mentorMatchesInterest({ ...candidate, expertise: `${expertise} ${experience}` }, interest)) };
    }).filter(mentor => (!expertId || String(mentor.id) === String(expertId)) && (!field || mentorMatchesInterest({ ...mentor, expertise: `${mentor.expertise} ${mentor.experience}` }, field))
        && (!availableOnly || mentor.slots > 0) && (!search || normalizeMentorText(`${mentor.name} ${mentor.expertise} ${mentor.experience} ${mentor.tempat_kerja || ""} ${mentor.specialties.join(" ")}`).includes(search)))
        .sort((a, b) => b.matches.length - a.matches.length || Number(b.slots > 0) - Number(a.slots > 0) || a.name.localeCompare(b.name, "id"));
}
