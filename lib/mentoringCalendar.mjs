const stamp = value => new Date(value).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
const text = value => String(value || '').replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const httpUrl = value => { try { const u = new URL(value); return ['https:', 'http:'].includes(u.protocol) ? u.href : ''; } catch { return ''; } };
function fold(line) {
    const encoder = new TextEncoder();
    const parts = []; let current = '', bytes = 0;
    for (const char of line) {
        const size = encoder.encode(char).length;
        if (bytes + size > 75) { parts.push(current); current = ' '; bytes = 1; }
        current += char; bytes += size;
    }
    parts.push(current); return parts.join('\r\n');
}
export function calendarEvent(meeting, kind = 'session') {
    if (!meeting?.id || !/^[a-zA-Z0-9_-]+$/.test(meeting.id)) return null;
    const task = kind === 'task';
    if (task ? meeting.status !== 'completed' || !['open', 'revision'].includes(meeting.task_status) : meeting.status !== 'scheduled') return null;
    const start = Date.parse(task ? meeting.task_due_at : meeting.starts_at);
    if (!Number.isFinite(start)) return null;
    const minutes = task ? 15 : Math.min(480, Math.max(15, Number(meeting.duration_minutes) || 60));
    // Private reviews, submissions, contact details and evidence never enter calendar exports.
    return { id: `${meeting.id}-${task ? 'task' : 'session'}`, title: task ? `Tenggat: ${meeting.task_title || 'Tindak lanjut mentoring'}` : `Mentoring: ${meeting.topic || 'Sesi Alumnova'}`,
        start, end: start + minutes * 60000, location: task ? '' : meeting.location || '',
        description: ['Alumnova · Periksa dashboard untuk jadwal dan status terbaru.', !task && httpUrl(meeting.meeting_url)].filter(Boolean).join('\n'),
        tentative: !task && meeting.response_status !== 'confirmed', sequence: Math.max(0, Number(task ? meeting.task_version : meeting.schedule_version) || 1) };
}
export function buildCalendar(event, now = Date.now()) {
    if (!event) throw new Error('Jadwal ini tidak dapat disimpan ke kalender.');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Alumnova//Mentoring//ID', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
        `UID:${event.id}@alumnova.vercel.app`, `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(event.start)}`, `DTEND:${stamp(event.end)}`,
        `SEQUENCE:${event.sequence}`, `SUMMARY:${text(event.title)}`, `DESCRIPTION:${text(event.description)}`, `LOCATION:${text(event.location)}`,
        `STATUS:${event.tentative ? 'TENTATIVE' : 'CONFIRMED'}`, 'CLASS:PRIVATE', 'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', 'DESCRIPTION:Pengingat mentoring Alumnova', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].map(fold).join('\r\n');
}
export function googleCalendarUrl(event) {
    if (!event) return '';
    const params = new URLSearchParams({ action: 'TEMPLATE', text: event.title, dates: `${stamp(event.start)}/${stamp(event.end)}`, details: event.description, location: event.location, ctz: 'Asia/Jakarta' });
    return 'https://calendar.google.com/calendar/render?' + params;
}
