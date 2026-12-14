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
