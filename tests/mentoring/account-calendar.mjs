import assert from 'node:assert/strict';
import { accountEmail, safeAccountReturn, startGoogle, finishGoogle, isGoogleIdentityConflict, GOOGLE_INTENT } from '../../lib/googleAccount.mjs';
import { mentoringReminders } from '../../lib/mentoringReminders.mjs';
import { calendarEvent, buildCalendar, googleCalendarUrl } from '../../lib/mentoringCalendar.mjs';

const now = Date.parse('2026-12-20T03:00:00Z');
const memory = new Map();
const storage = { setItem: (k, v) => memory.set(k, v), getItem: k => memory.get(k), removeItem: k => memory.delete(k) };
const guest = { id: 'old-user', is_anonymous: true, user_metadata: { tracking_email: 'old@example.test' } };
let session = { user: guest }, linked = 0, signedIn = 0;
const auth = {
    getSession: async () => ({ data: { session } }),
    linkIdentity: async ({ provider, options }) => { assert.equal(provider, 'google'); assert.equal(options.redirectTo, 'https://alumnova.vercel.app/auth/callback'); linked++; return { data: { url: 'https://provider.test/link' } }; },
    signInWithOAuth: async () => { signedIn++; return { data: { url: 'https://provider.test/login' } }; },
    initialize: async () => ({}), getUser: async () => ({ data: { user: session?.user } }), refreshSession: async () => ({ data: { session } }),
};
await startGoogle(auth, storage, 'https://alumnova.vercel.app', '/talent-pool/mentoring?expert=123', now);
assert.equal(linked, 1); assert.equal(signedIn, 0);
const intent = storage.getItem(GOOGLE_INTENT);
await assert.rejects(finishGoogle(auth, storage, 'https://alumnova.vercel.app/auth/callback?error_code=identity_already_exists', now), /akun Alumnova lain/);
assert.equal(session.user.id, 'old-user'); assert.equal(signedIn, 0);
session = { user: { id: 'old-user', email: 'verified@example.test', is_anonymous: false, identities: [{ provider: 'google' }] } };
assert.equal(accountEmail(session, 'admin@example.test'), 'verified@example.test');
assert.equal(accountEmail({ user: guest }, 'wrong@example.test'), 'old@example.test');
assert.equal((await finishGoogle(auth, storage, 'https://alumnova.vercel.app/auth/callback', now)).next, '/talent-pool/mentoring?expert=123');
assert.equal(storage.getItem(GOOGLE_INTENT), undefined);
storage.setItem(GOOGLE_INTENT, intent); session.user.id = 'another-user';
await assert.rejects(finishGoogle(auth, storage, 'https://alumnova.vercel.app/auth/callback', now), /berbeda/);
await assert.rejects(finishGoogle(auth, storage, 'https://alumnova.vercel.app/auth/callback', now + 31 * 60000), /kedaluwarsa/);
session = null; await startGoogle(auth, storage, 'https://alumnova.vercel.app', '//external.test', now); assert.equal(signedIn, 1);
for (const next of ['https://evil.test', '//evil.test', '/\\evil.test', '/auth/callback', '/a/../auth/callback', '/\nevil.test']) assert.equal(safeAccountReturn(next), '/talent-pool/mentoring');
session = { user: guest };
await assert.rejects(startGoogle({ ...auth, linkIdentity: async () => ({ error: { code: 'manual_linking_disabled' } }) }, storage, 'https://alumnova.vercel.app', '/', now), /penghubungan/);
assert.equal(signedIn, 1); assert.equal(session.user.id, 'old-user');
await assert.rejects(startGoogle(auth, storage, 'https://alumnova.vercel.app', '/', now, {mode:'login'}), /Konfirmasi perpindahan/);
assert.equal(signedIn, 1); assert.equal(session.user.id, 'old-user');
await assert.rejects(finishGoogle(auth, storage, 'https://alumnova.vercel.app/auth/callback#error_code=identity_already_exists', now), error => isGoogleIdentityConflict(error));
const linksBefore = linked;
await startGoogle(auth, storage, 'https://alumnova.vercel.app', '/talent-pool/mentoring', now, {mode:'login',switchConfirmed:true});
assert.equal(signedIn, 2);assert.equal(linked, linksBefore);assert.equal(session.user.id, 'old-user');
assert.equal(JSON.parse(storage.getItem(GOOGLE_INTENT)).mode, 'login');
session = {user:{id:'existing-google-user',email:'returning@example.test',is_anonymous:false,identities:[{provider:'google'}]}};
const recovered = await finishGoogle(auth, storage, 'https://alumnova.vercel.app/auth/callback', now);
assert.equal(recovered.user.id, 'existing-google-user');assert.equal(recovered.next, '/talent-pool/mentoring');
assert.equal(storage.getItem(GOOGLE_INTENT),undefined);
console.log('ACCOUNT RECOVERY PASS conflict code retained, no implicit switch, confirmation required, explicit login uses OAuth and accepts the verified existing identity');
console.log('ACCOUNT PASS guest linking, existing account login, return path, expiry, identity mismatch, conflict preservation, verified email priority');

const meeting = { id: 'meeting-1', request_id: 'request-1', status: 'scheduled', starts_at: '2026-12-20T04:00:00Z', duration_minutes: 45, topic: 'Diskusi é漢字 '.repeat(30) + '\nBEGIN:VEVENT', response_status: 'confirmed', schedule_version: 3, meeting_url: 'https://meet.example.test/abc', location: 'Ruang A; Padang', note: 'PRIVATE NOTES', progress_note: 'PRIVATE WORK', task_title: 'Kirim hasil', task_due_at: '2026-12-20T02:00:00Z', task_version: 2, task_status: 'open' };
const event = calendarEvent(meeting); const ics = buildCalendar(event, now);
assert.ok(ics.includes('DTSTART:20261220T040000Z\r\nDTEND:20261220T044500Z'));
assert.ok(ics.includes('SEQUENCE:3')); assert.ok(ics.includes('TRIGGER:-PT30M'));
assert.equal(ics.split('\r\n').filter(line => line === 'BEGIN:VEVENT').length, 1);
assert.ok(ics.split('\r\n').every(line => Buffer.byteLength(line) <= 75));
assert.ok(!ics.includes('PRIVATE NOTES') && !ics.includes('PRIVATE WORK'));
assert.equal(new URL(googleCalendarUrl(event)).searchParams.get('dates'), '20261220T040000Z/20261220T044500Z');
assert.equal(calendarEvent({ ...meeting, status: 'cancelled' }), null);
assert.equal(calendarEvent({ ...meeting, starts_at: 'invalid' }), null);
assert.equal(calendarEvent({ ...meeting, status: 'completed', task_status: 'completed' }, 'task'), null);
assert.equal(calendarEvent({ ...meeting, status: 'completed' }, 'task').start, Date.parse(meeting.task_due_at));
assert.ok(!calendarEvent({ ...meeting, meeting_url: 'javascript:alert(1)' }).description.includes('javascript:'));
console.log('CALENDAR PASS UTC/WIB conversion, stable UID/version, Unicode folding, injection escaping, private content exclusion, cancelled/finished item exclusion');

const data = { mentorRequests: [{ id: 'request-1', status: 'accepted', participant_id: 'mentee', mentor_id: 'mentor', mentor_name: 'Mentor', participant_name: 'Mentee' }], mentorMeetings: [meeting], mentors: [] };
assert.equal(mentoringReminders(data, 'outsider', now).length, 0);
assert.equal(mentoringReminders(data, 'mentee', now)[0].title, 'Sesi dalam 24 jam');
data.mentorMeetings[0] = { ...meeting, response_status: 'change_requested' };
assert.equal(mentoringReminders(data, 'mentor', now)[0].title, 'Mentee meminta perubahan jadwal');
data.mentorMeetings[0] = { ...meeting, status: 'completed' };
assert.ok(mentoringReminders(data, 'mentee', now)[0].title.includes('Lewat tenggat'));
data.mentorMeetings[0].task_status = 'submitted';
assert.equal(mentoringReminders(data, 'mentor', now)[0].title, 'Tinjau hasil mentee');
data.mentorMeetings[0].task_status = 'completed';
assert.ok(!mentoringReminders(data, 'mentee', now).some(item => item.id.startsWith('task-')));
data.mentorRequests[0].status = 'withdrawn';
assert.equal(mentoringReminders(data, 'mentee', now).length, 0);
console.log('REMINDERS PASS role scope, confirmation changes, session timing, overdue tasks, review queue and closed-request exclusion');
