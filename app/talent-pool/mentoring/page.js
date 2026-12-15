import MentoringWorkspace from "@/components/mentoring/MentoringWorkspace";

export const metadata = { title: "Mentoring & Pengembangan | Alumnova" };

export default async function TalentMentoringPage({ searchParams }) {
    const params = await searchParams;
    const expertId = typeof params?.expert === "string" ? params.expert.slice(0, 200) : "";
    return <MentoringWorkspace initialView={expertId ? "mentors" : "overview"} initialExpertId={expertId} />;
}
