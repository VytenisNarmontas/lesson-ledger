import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expandCalendar, studentName, validateFeedUrl } from './calendar.mjs';

const wrap = (...events) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LessonLedger QA//EN', ...events, 'END:VCALENDAR'].join('\r\n');
const event = (uid, summary, start, extra = [], end) => ['BEGIN:VEVENT', `UID:${uid}`, `SUMMARY:${summary}`, `DTSTART${start}`, end ? `DTEND${end}` : 'DURATION:PT1H', ...extra, 'END:VEVENT'].join('\r\n');
const config = { marker: '[lesson]', timezone: 'Europe/Vilnius', fromEpoch: Date.parse('2026-10-01T21:00:00Z') / 1000, toEpoch: Date.parse('2026-11-10T00:00:00Z') / 1000 };

test('only tagged private names match', () => {
  assert.equal(studentName('ALEX'), null);
  assert.equal(studentName('[lesson] ALEX'), 'ALEX');
  assert.equal(studentName('Alex [LESSON]'), 'Alex');
  assert.equal(studentName('[lesson] MAT - 8 - Jordan | [ignore]'), null);
  assert.equal(studentName('[lesson]'), null);
  assert.equal(studentName('#private Jamie', '#private'), 'Jamie');
});
test('tracking starts at Vilnius midnight; future/all-day/unmarked/cancelled ignored', () => {
  const output = expandCalendar(wrap(
    event('old', '[lesson] ALEX', ':20261001T205959Z'),
    event('start', '[lesson] ALEX', ':20261001T210000Z'),
    event('day', '[lesson] JAMIE', ';VALUE=DATE:20261002'),
    event('future', '[lesson] MORGAN', ':20261111T170000Z'),
    event('none', 'ALEX', ':20261002T170000Z'),
    event('cancelled', '[lesson] CASEY', ':20261002T170000Z', ['STATUS:CANCELLED'])
  ), config);
  assert.equal(output.length, 1);
  assert.equal(output[0].StartUtc, '2026-10-01T21:00:00.000Z');
});
test('weekly recurrence catches up and DST preserves the local lesson time', () => {
  const output = expandCalendar(wrap(event('weekly', '[lesson] JAMIE', ';TZID=Europe/Vilnius:20260924T190000', ['RRULE:FREQ=WEEKLY;COUNT=7'])), config);
  assert.equal(output.length, 5);
  assert.equal(output[0].StartUtc, '2026-10-08T16:00:00.000Z');
  assert.equal(output[3].StartUtc, '2026-10-29T17:00:00.000Z');
  assert.equal(new Set(output.map(x => x.Key)).size, 5);
});
test('rescheduling a single event preserves its deduplication key', () => {
  const first = expandCalendar(wrap(event('single', '[lesson] ALEX', ':20261002T170000Z')), config);
  const moved = expandCalendar(wrap(event('single', '[lesson] ALEX', ':20261003T170000Z')), config);
  assert.equal(first[0].Key, moved[0].Key);
});
test('moved and cancelled instances are handled without polluting another student series', () => {
  const output = expandCalendar(wrap(
    event('alex', '[lesson] ALEX', ':20261002T170000Z', ['RRULE:FREQ=WEEKLY;COUNT=3']),
    event('alex', '[lesson] ALEX', ':20261010T180000Z', ['RECURRENCE-ID:20261009T170000Z']),
    event('alex', '[lesson] ALEX', ':20261016T170000Z', ['RECURRENCE-ID:20261016T170000Z', 'STATUS:CANCELLED']),
    event('jamie', '[lesson] JAMIE', ':20261002T170000Z', ['RRULE:FREQ=WEEKLY;COUNT=3'])
  ), config);
  assert.equal(output.length, 5);
  assert.equal(output.filter(e => e.StudentName === 'JAMIE').length, 3);
  assert.equal(output.filter(e => e.StudentName === 'ALEX').length, 2);
  const moved = output.find(e => e.StudentName === 'ALEX' && e.StartUtc.includes('10-10'));
  const original = expandCalendar(wrap(event('alex', '[lesson] ALEX', ':20261002T170000Z', ['RRULE:FREQ=WEEKLY;COUNT=3'])), config).find(e => e.StartUtc.includes('10-09'));
  assert.equal(moved.Key, original.Key);
});
test('EXDATE removes a cancelled recurring lesson', () => {
  const output = expandCalendar(wrap(event('ex', '[lesson] CASEY', ':20261002T170000Z', ['RRULE:FREQ=WEEKLY;COUNT=3', 'EXDATE:20261009T170000Z'])), config);
  assert.equal(output.length, 2);
});
test('minimal cancellation exceptions without DTSTART are ignored safely', () => {
  const cancelled = ['BEGIN:VEVENT', 'UID:minimal', 'RECURRENCE-ID:20261009T170000Z', 'STATUS:CANCELLED', 'END:VEVENT'].join('\r\n');
  const output = expandCalendar(wrap(event('minimal', '[lesson] ALEX', ':20261002T170000Z', ['RRULE:FREQ=WEEKLY;COUNT=3']), cancelled), config);
  assert.equal(output.length, 2);
});
test('an exception moved into the tracking interval from a later original date is found', () => {
  const output = expandCalendar(wrap(
    event('move', '[lesson] TAYLOR', ':20261112T170000Z', ['RRULE:FREQ=WEEKLY;COUNT=2']),
    event('move', '[lesson] TAYLOR', ':20261003T170000Z', ['RECURRENCE-ID:20261112T170000Z'])
  ), config);
  assert.equal(output.length, 1);
  assert.equal(output[0].StartUtc, '2026-10-03T17:00:00.000Z');
});
test('unrelated dense series do not prevent syncing tutoring lessons', () => {
  const output = expandCalendar(wrap(
    event('dense', 'Drink water', ':20000101T000000Z', ['RRULE:FREQ=SECONDLY']),
    event('lesson', '[lesson] ALEX', ':20261002T170000Z')
  ), config);
  assert.equal(output.length, 1);
});
test('an untagged event with a missing timezone definition cannot block lessons', () => {
  const report = {};
  const output = expandCalendar(wrap(
    event('imported', 'Dentist', ';TZID=Custom/ImportedZone:20261002T170000'),
    event('lesson', '[lesson] Alex', ':20261002T170000Z')
  ), config, report);
  assert.equal(output.length, 1);
  assert.equal(output[0].StudentName, 'Alex');
  assert.equal(report.SkippedCalendarGroups, 0);
});
test('an invalid tagged timezone is reported without discarding other lessons', () => {
  const report = {};
  const output = expandCalendar(wrap(
    event('imported', '[lesson] Alex', ';TZID=Custom/ImportedZone:20261002T170000'),
    event('lesson', '[lesson] Jamie', ':20261002T170000Z')
  ), config, report);
  assert.equal(output.length, 1);
  assert.equal(output[0].StudentName, 'Jamie');
  assert.equal(report.SkippedCalendarGroups, 1);
});
test('a cancelled master suppresses detached moved lessons and identifies old cached occurrences', () => {
  const rules = ['RRULE:FREQ=WEEKLY;COUNT=3'];
  const master = event('series', '[lesson] Alex', ':20261002T170000Z', rules);
  const moved = event('series', '[lesson] Alex', ':20261010T180000Z', ['RECURRENCE-ID:20261009T170000Z']);
  const before = expandCalendar(wrap(master, moved), config);
  const report = {};
  const after = expandCalendar(wrap(event('series', '[lesson] Alex', ':20261002T170000Z', [...rules, 'STATUS:CANCELLED']), moved), config, report);
  assert.equal(after.length, 0);
  assert.ok(before.every(lesson => report.ExcludedEventKeys.includes(lesson.Key)));
  assert.deepEqual(report.CancelledSeriesKeys, [before[0].SeriesKey]);
});
test('a minimal THISANDFUTURE cancellation removes its range without throwing', () => {
  const master = event('range', '[lesson] Jamie', ':20261002T170000Z', ['RRULE:FREQ=WEEKLY;COUNT=4']);
  const cancel = ['BEGIN:VEVENT', 'UID:range', 'RECURRENCE-ID;RANGE=THISANDFUTURE:20261009T170000Z', 'STATUS:CANCELLED', 'END:VEVENT'].join('\r\n');
  const before = expandCalendar(wrap(master), config);
  const report = {};
  const after = expandCalendar(wrap(master, cancel), config, report);
  assert.deepEqual(after.map(lesson => lesson.Key), [before[0].Key]);
  assert.ok(before.slice(1).every(lesson => report.ExcludedEventKeys.includes(lesson.Key)));
});
test('feed is restricted to Google HTTPS iCal addresses', () => {
  assert.equal(validateFeedUrl('https://calendar.google.com/calendar/ical/example/private-example/basic.ics').hostname, 'calendar.google.com');
  for (const url of ['http://calendar.google.com/calendar/ical/a/basic.ics', 'https://evil.example/basic.ics', 'https://calendar.google.com/calendar/ical/a/basic.ics?q=secret', 'https://calendar.google.com.evil.example/calendar/ical/a/basic.ics']) assert.throws(() => validateFeedUrl(url));
});
