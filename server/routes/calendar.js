const express = require('express');
const { LUNCH_TIMES } = require('../utils/lunchTimes');
const { schoolTimeZone } = require('../config/deployment');
const schoolSettings = require('../utils/schoolSettings');
const router = express.Router();
const auth = require('../middleware/auth');
const { upsertCalendarEvent, parseEventIds, joinEventIds } = require('../utils/calendarService');
const TutoringRequest = require('../models/TutoringRequest');
const Teacher = require('../models/Teacher');
const Student = require('../models/Student');
const { roomFor, roomLabel, inviteTitle } = require('../utils/rooms');
const { Op } = require('sequelize');

// Creates/updates the calendar events for one organizer's future sessions.
// The organizer is the session's teacher: the signed-in teacher for their own
// sessions, or a tutor for students sent to them - so one tutor event per
// lunch block lists every student coming, whoever sent them. Every active
// future request is grouped (sent ones included) so existing event ids are
// found and no student is dropped when an event is updated.
async function syncInvitesFor(organizer) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const allRequests = await TutoringRequest.findAll({
    where: {
      TeacherId: organizer.id,
      // Cancelled requests must be excluded, not just skipped: an overridden
      // request that still reached this query would put its student back on
      // the attendee list of an event they were just withdrawn from.
      status: 'active',
      date: {
        [Op.gte]: today // Only future dates
      }
    },
    include: [
      { model: Student, attributes: ['id', 'first_name', 'last_name', 'email'] }
    ]
  });

  const results = [];
  if (!allRequests.some(r => !r.invite_sent)) return results;

  // Group ALL requests by date AND time slot (merging contiguous lunches).
  // Including sent requests ensures: (a) their calendar_event_id is discoverable,
  // and (b) their students are included in the attendee list so they aren't dropped
  // when Google Calendar replaces the attendee list on an update.
  const groupedByDateAndTime = groupByDateAndTimeSlot(allRequests);

  // Snapshot which requests are pending *before* any group is processed. A
  // request with non-contiguous lunches (A, B, D) sits in two groups, and
  // reading the live `invite_sent` flag would make the second group skip it
  // once the first group has marked it sent.
  const pendingIds = new Set(allRequests.filter(r => !r.invite_sent).map(r => r.id));


  // The teacher's room on each date, looked up once per date. A room
  // override covers the whole day, so every event that day shares it.
  const roomByDate = new Map();
  const roomOn = async (date) => {
    if (!roomByDate.has(date)) {
      roomByDate.set(date, (await roomFor(organizer.id, date)).room);
    }
    return roomByDate.get(date);
  };

  // For each unique date+time combination
  for (const group of groupedByDateAndTime) {
    // Skip groups where every request has already been sent
    const pendingInGroup = group.entries.filter(e => pendingIds.has(e.request.id));
    if (pendingInGroup.length === 0) continue;

    // Find this chunk's existing event from any request in the group. Each
    // request stores one id per chunk, so look up the slot for this chunk -
    // otherwise the D group of an A,B,D request would pick up (and move) the
    // A+B event.
    const existingEventId = group.entries
      .map(e => parseEventIds(e.request.calendar_event_id)[e.chunkIndex])
      .find(Boolean);

    // Exclude students whose requests are manually marked (invite_sent=true, calendar_event_id=null)
    // so the app never sends a duplicate Google Calendar invite for teacher-handled students.
    const manuallyMarkedStudentIds = new Set(
      group.requests
        .filter(r => r.invite_sent && !r.calendar_event_id)
        .map(r => r.Student.id)
    );
    const groupAttendees = group.students
      .filter(s => !manuallyMarkedStudentIds.has(s.id))
      .map(student => ({
        email: student.email,
        displayName: `${student.first_name} ${student.last_name}`
      }));

    // If every student in this group was manually marked, skip the Google Calendar call
    if (groupAttendees.length === 0) continue;

    const eventDetails = {
      summary: inviteTitle(organizer.last_name, await roomOn(group.date)),
      description: `Tutoring session today during ${schoolSettings.get('homeroomLabel')}.`,
      location: roomLabel(await roomOn(group.date)),
      startDateTime: group.startDateTime,
      endDateTime: group.endDateTime,
      // Include all non-manually-marked students so existing attendees are not dropped
      attendees: groupAttendees
    };

    // Create or update the event
    const event = await upsertCalendarEvent(organizer.id, eventDetails, existingEventId);

    // Record this chunk's event on each previously-unsent request; avoid
    // clobbering already-sent records. A request is only marked sent once
    // every one of its chunks has an event, so a failure partway through
    // leaves it pending and the next run reuses the events already created.
    for (const { request, chunkIndex, chunkCount } of pendingInGroup) {
      const eventIds = parseEventIds(request.calendar_event_id);
      eventIds[chunkIndex] = event.id;
      const allChunksSent = Array.from({ length: chunkCount }, (_, i) => eventIds[i]).every(Boolean);
      await request.update({
        invite_sent: allChunksSent,
        invite_sent_at: allChunksSent ? new Date() : null,
        calendar_event_id: joinEventIds(eventIds)
      });
    }

    results.push({
      organizerId: organizer.id,
      action: existingEventId ? 'updated' : 'created',
      eventId: event.id,
      date: group.date,
      timeSlot: group.timeSlot,
      studentCount: groupAttendees.length
    });
  }

  return results;
}

// @route   POST /api/calendar/send-invites
// @desc    Create/update calendar invites for pending tutoring requests: the
//          teacher's own, and those of students they sent to a tutor (sent
//          from the tutor's calendar).
// @access  Private
router.post('/send-invites', auth, async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const sentTo = await TutoringRequest.findAll({
      where: {
        SentById: req.teacher.id,
        status: 'active',
        invite_sent: false,
        date: { [Op.gte]: today }
      },
      attributes: ['TeacherId'],
      raw: true
    });
    const tutorIds = [...new Set(sentTo.map(r => r.TeacherId))].filter(id => id !== req.teacher.id);
    const tutors = tutorIds.length
      ? await Teacher.findAll({ where: { id: tutorIds }, attributes: ['id', 'last_name'], raw: true })
      : [];

    const results = [...await syncInvitesFor({ id: req.teacher.id, last_name: req.user.last_name })];
    // Students sent to a tutor go out from the tutor's calendar, which needs
    // the tutor to have signed in once. One tutor failing doesn't undo the
    // invites already sent; it's reported so the teacher knows who's missing.
    const failedTutors = [];
    for (const tutor of tutors) {
      try {
        results.push(...await syncInvitesFor(tutor));
      } catch (err) {
        console.error(`Error sending invites from tutor ${tutor.id}:`, err.message);
        failedTutors.push(tutor.last_name);
      }
    }

    if (failedTutors.length > 0) {
      return res.status(500).json({
        msg: 'Failed to create some calendar invites',
        details: `Invites for students sent to ${failedTutors.join(', ')} couldn't be sent. `
          + 'They need to sign in to the app once before invites can go out from their calendar.',
        results
      });
    }

    if (results.length === 0) {
      return res.status(200).json({
        msg: 'All invites are up to date!',
        results: []
      });
    }

    res.json({
      msg: `Processed ${results.length} calendar event(s)`,
      results: results
    });

  } catch (err) {
    console.error('Error creating calendar invites:', err);
    res.status(500).json({ msg: 'Failed to create calendar invites' });
  }
});

// @route   GET /api/calendar/pending-count
// @desc    Get count of pending invites for this teacher
// @access  Private
router.get('/pending-count', auth, async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const count = await TutoringRequest.count({
      where: {
        [Op.or]: [{ TeacherId: req.teacher.id }, { SentById: req.teacher.id }],
        status: 'active',
        date: {
          [Op.gte]: today
        },
        invite_sent: false
      }
    });

    res.json({ pendingCount: count });
  } catch (err) {
    console.error('Error getting pending count:', err);
    res.status(500).json({ msg: 'Server error' });
  }
});

// @route   PATCH /api/calendar/mark-sent/:id
// @desc    Manually mark a tutoring request as invite-sent (teacher handled it outside the app)
// @access  Private
router.patch('/mark-sent/:id', auth, async (req, res) => {
  try {
    const request = await TutoringRequest.findOne({
      where: {
        id: req.params.id,
        [Op.or]: [{ TeacherId: req.teacher.id }, { SentById: req.teacher.id }],
        status: 'active'
      }
    });

    if (!request) {
      return res.status(404).json({ error: 'Request not found' });
    }

    await request.update({ invite_sent: true, invite_sent_at: new Date() });
    res.json({ msg: 'Marked as manually sent', request });
  } catch (err) {
    console.error('Error marking invite as sent:', err);
    res.status(500).json({ msg: 'Server error' });
  }
});

// @route   PATCH /api/calendar/unmark-sent/:id
// @desc    Undo a manual mark (only allowed when no Google Calendar event is attached)
// @access  Private
router.patch('/unmark-sent/:id', auth, async (req, res) => {
  try {
    const request = await TutoringRequest.findOne({
      where: {
        id: req.params.id,
        [Op.or]: [{ TeacherId: req.teacher.id }, { SentById: req.teacher.id }],
        status: 'active'
      }
    });

    if (!request) {
      return res.status(404).json({ error: 'Request not found' });
    }

    if (request.calendar_event_id) {
      return res.status(400).json({ msg: 'Cannot unmark an invite that was sent via the app' });
    }

    await request.update({ invite_sent: false, invite_sent_at: null });
    res.json({ msg: 'Invite unmarked', request });
  } catch (err) {
    console.error('Error unmarking invite:', err);
    res.status(500).json({ msg: 'Server error' });
  }
});

// Helper: Group requests by date AND merge ONLY contiguous lunch periods
function groupByDateAndTimeSlot(requests) {
  const groups = {};

  requests.forEach(request => {
    const lunchPeriods = [];
    if (request.lunchA) lunchPeriods.push('A');
    if (request.lunchB) lunchPeriods.push('B');
    if (request.lunchC) lunchPeriods.push('C');
    if (request.lunchD) lunchPeriods.push('D');

    // Break into contiguous chunks
    const chunks = getContiguousChunks(lunchPeriods);

    chunks.forEach((chunk, chunkIndex) => {
      const timeSlot = getMergedTimeSlot(chunk, request.date);
      const key = `${request.date}-${timeSlot.start}-${timeSlot.end}`;

      if (!groups[key]) {
        groups[key] = {
          date: request.date,
          timeSlot: chunk.join('+'), // e.g., "A", "A+B", "B+C+D"
          startDateTime: timeSlot.start,
          endDateTime: timeSlot.end,
          students: [],
          requests: [],
          // Which chunk of each request this group covers, so the request's
          // per-chunk event id can be found and stored.
          entries: []
        };
      }

      // Only add student if not already in this group
      if (!groups[key].students.find(s => s.id === request.Student.id)) {
        groups[key].students.push(request.Student);
      }
      
      groups[key].requests.push(request);
      groups[key].entries.push({ request, chunkIndex, chunkCount: chunks.length });
    });
  });

  return Object.values(groups);
}

// Helper: Break lunch periods into contiguous chunks
// Example: ['A', 'B', 'D'] becomes [['A', 'B'], ['D']]
function getContiguousChunks(lunchPeriods) {
  if (lunchPeriods.length === 0) return [];
  
  const order = { 'A': 0, 'B': 1, 'C': 2, 'D': 3 };
  const sorted = [...lunchPeriods].sort((a, b) => order[a] - order[b]);
  
  const chunks = [];
  let currentChunk = [sorted[0]];
  
  for (let i = 1; i < sorted.length; i++) {
    const current = sorted[i];
    const previous = sorted[i - 1];
    
    // Check if contiguous (e.g., A->B is contiguous, A->C is not)
    if (order[current] === order[previous] + 1) {
      currentChunk.push(current);
    } else {
      // Gap detected, start new chunk
      chunks.push(currentChunk);
      currentChunk = [current];
    }
  }
  
  // Don't forget the last chunk
  chunks.push(currentChunk);
  return chunks;
}

// Helper: Get merged time slot spanning multiple lunch periods
function getMergedTimeSlot(lunchPeriods, date) {
  const times = LUNCH_TIMES;

  // Get earliest start time
  const firstLunch = lunchPeriods[0];
  const startTime = times[firstLunch].start;

  // Get latest end time
  const lastLunch = lunchPeriods[lunchPeriods.length - 1];
  const endTime = times[lastLunch].end;

  return {
    start: toSchoolISO(date, startTime),
    end: toSchoolISO(date, endTime)
  };
}
// 'YYYY-MM-DD' + 'HH:MM' wall-clock time in the school's zone, as an ISO
// string with that zone's UTC offset on that date (DST-aware).
function toSchoolISO(date, time) {
  return `${date}T${time}:00${zoneOffset(date, time)}`;
}

// The school zone's UTC offset ("-05:00", "+05:30") at a wall-clock time.
// Offsets are looked up at the instant the wall time would be in UTC and then
// once more at the corrected instant, which lands on the right side of a DST
// change for any time a school would schedule tutoring.
function zoneOffset(date, time, timeZone = schoolTimeZone) {
  const asUtc = new Date(`${date}T${time}:00Z`);
  const first = offsetMinutesAt(asUtc, timeZone);
  const minutes = offsetMinutesAt(new Date(asUtc.getTime() - first * 60000), timeZone);
  const sign = minutes < 0 ? '-' : '+';
  const abs = Math.abs(minutes);
  return `${sign}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
}

function offsetMinutesAt(instant, timeZone) {
  const name = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'shortOffset' })
    .formatToParts(instant)
    .find(p => p.type === 'timeZoneName').value; // "GMT", "GMT-5", "GMT+5:30"
  const match = name.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
  if (!match) return 0;
  const total = Number(match[2]) * 60 + Number(match[3] || 0);
  return match[1] === '-' ? -total : total;
}

module.exports = router;
// Exported for tests.
module.exports.zoneOffset = zoneOffset;
