import { supabase } from "@/lib/supabase";

let opening = null;

// A Supabase anonymous session owns the visitor's writes and private attachments.
// The entered email is contact/tracking data, never a credential or an admin grant.
export function ensureVisitorSession(email) {
    if (opening) return opening.email === email ? opening.promise : opening.promise.catch(() => {}).then(() => ensureVisitorSession(email));
    const promise = (async () => {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        let session = data.session;
        if (session && !session.user.is_anonymous) email = session.user.email?.trim().toLowerCase();
        const sessionEmail = session?.user?.is_anonymous ? session.user.user_metadata?.tracking_email : session?.user?.email;
        if (session && sessionEmail?.toLowerCase() !== email) {
            throw new Error("Email berbeda dari sesi yang sedang aktif. Muat ulang halaman untuk melanjutkan akun asal.");
        }
        if (!session) {
            const result = await supabase.auth.signInAnonymously({ options: { data: { tracking_email: email } } });
            if (result.error) throw result.error;
            session = result.data.session;
        }
        if (!session) throw new Error("Sesi belum tersedia. Silakan coba lagi.");
        const { data: visitor, error: registerError } = await supabase.rpc("mentoring_visitor_register", { p_email: email });
        if (registerError) throw registerError;
        if (visitor?.userId !== session.user.id) throw new Error("Sesi pengunjung berubah. Muat ulang halaman.");
        return { ...session, user: { ...session.user, email: visitor.email } };
    })().finally(() => { opening = null; });
    opening = { email, promise };
    return promise;
}
