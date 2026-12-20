import MentoringWorkspace from "@/components/mentoring/MentoringWorkspace";

export const metadata = { title: "Mentoring & Pengembangan | Alumnova" };

export default async function TalentMentoringPage({ searchParams }) {
    const params = await searchParams;
    const expertId = typeof params?.expert === "string" ? params.expert.slice(0, 200) : "";
    const view = ["mentors", "mentorRequests", "overview"].includes(params?.view) ? params.view : "overview";
    return <MentoringWorkspace initialView={expertId ? "mentors" : view} initialExpertId={expertId} />;
}
