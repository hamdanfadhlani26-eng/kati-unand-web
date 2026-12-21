export const GOOGLE_INTENT = 'alumnova_google_intent';

export function accountEmail(session, fallback = '') {
    const user = session?.user;
    return (user ? (user.is_anonymous ? user.user_metadata?.tracking_email || fallback : user.email || '') : fallback).trim().toLowerCase();
}

export function safeAccountReturn(value) {
    if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || /[\\\u0000-\u0020]/.test(value)) return '/talent-pool/mentoring';
    const url = new URL(value, 'https://alumnova.vercel.app');
    return url.origin === 'https://alumnova.vercel.app' && !url.pathname.startsWith('/auth/') ? url.pathname + url.search : '/talent-pool/mentoring';
}

export function isGoogleIdentityConflict(error) {
    return /identity_already_exists|email_exists|identity_already_linked/.test(String(error?.code || error?.details?.code || '') + String(error?.message || ''));
}

export function googleError(error) {
    const code = error?.code || error?.details?.code || '';
    const message = String(error?.message || '');
    if (isGoogleIdentityConflict(error)) return 'Google ini sudah terhubung ke akun Alumnova lain. Pilih Masuk ke akun Google saya untuk membuka akun tersebut. Data sesi pengunjung tidak digabungkan otomatis.';
    if (/manual_linking_disabled|manual linking/i.test(code + message)) return 'Pengelola perlu mengaktifkan penghubungan akun Google. Riwayat di perangkat ini tetap tersimpan.';
    if (/provider_disabled|unsupported_provider|provider is not enabled/i.test(code + message)) return 'Login Google belum diaktifkan oleh pengelola. Akses pengunjung tetap dapat digunakan sementara.';
    if (/access_denied/.test(code + message)) return 'Masuk dengan Google dibatalkan. Silakan coba lagi jika sudah siap.';
    return 'Masuk dengan Google belum berhasil. Coba lagi dari browser tempat Anda memulai login. Sesi yang sudah ada tidak dihapus.';
}

// Linking is intentional: a visitor keeps the same Auth UUID and all owned data.
// Switching to an existing account requires an explicit, confirmed login action.
// Never silently fall back after a failed link or claim data by typed email.
export async function startGoogle(auth, storage, origin, next, now = Date.now(), { mode = 'auto', switchConfirmed = false } = {}) {
    const { data, error } = await auth.getSession();
    if (error) throw error;
    const user = data.session?.user;
    if (!['auto', 'login'].includes(mode)) throw new Error('Pilihan masuk Google tidak valid.');
    if (mode === 'login' && user && !switchConfirmed) throw new Error('Konfirmasi perpindahan akun terlebih dahulu. Data sesi pengunjung tidak digabungkan otomatis.');
    if (mode !== 'login' && user?.identities?.some(identity => identity.provider === 'google')) throw new Error('Google sudah terhubung. Keluar terlebih dahulu untuk mengganti akun.');
    const shouldLink = !!user && mode !== 'login';
    const intent = { mode: shouldLink ? 'link' : 'login', userId: shouldLink ? user.id : null, next: safeAccountReturn(next), at: now };
    storage.setItem(GOOGLE_INTENT, JSON.stringify(intent));
    const options = { redirectTo: origin + '/auth/callback', skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } };
    const result = shouldLink ? await auth.linkIdentity({ provider: 'google', options }) : await auth.signInWithOAuth({ provider: 'google', options });
    if (result.error) { storage.removeItem(GOOGLE_INTENT); throw Object.assign(new Error(googleError(result.error)), { code: result.error.code }); }
    if (!result.data?.url) throw new Error('Alamat login Google belum tersedia. Silakan coba lagi.');
    return result.data.url;
}

export async function finishGoogle(auth, storage, callbackUrl, now = Date.now()) {
    const url = new URL(callbackUrl);
    const hash = new URLSearchParams(url.hash.slice(1));
    const errorCode = url.searchParams.get('error_code') || hash.get('error_code') || url.searchParams.get('error') || hash.get('error');
    if (errorCode) throw Object.assign(new Error(googleError({ code: errorCode })), { code: errorCode });
    let intent;
    try { intent = JSON.parse(storage.getItem(GOOGLE_INTENT)); } catch { /* Invalid or unavailable browser storage. */ }
    if (!intent || !['link', 'login'].includes(intent.mode) || !Number.isFinite(intent.at) || now - intent.at < 0 || now - intent.at > 30 * 60000) throw new Error('Permintaan login sudah kedaluwarsa. Mulai kembali dari tombol Google di Alumnova.');
    const initialized = await auth.initialize();
    if (initialized.error) throw new Error(googleError(initialized.error));
    const { data, error } = await auth.getUser();
    if (error) throw new Error(googleError(error));
    if (!data.user || data.user.is_anonymous || !data.user.email || !data.user.identities?.some(identity => identity.provider === 'google')) throw new Error('Google belum terhubung. Silakan ulangi dari tombol Hubungkan Google pada perangkat asal.');
    if (intent.mode === 'link' && data.user.id !== intent.userId) throw new Error('Akun yang kembali berbeda dari sesi asal. Hubungi pengelola; riwayat tidak dipindahkan otomatis.');
    const refreshed = await auth.refreshSession();
    if (refreshed.error || refreshed.data.session?.user.id !== data.user.id) throw new Error('Sesi Google belum diperbarui. Muat ulang halaman ini untuk mencoba kembali.');
    storage.removeItem(GOOGLE_INTENT);
    return { user: data.user, next: safeAccountReturn(intent.next) };
}
