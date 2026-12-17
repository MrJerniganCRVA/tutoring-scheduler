const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const TutoringRequest = require('../models/TutoringRequest');
const RoomOverride = require('../models/RoomOverride');
const Teacher = require('../models/Teacher');
const { normalizeRoom, roomFor, roomLabel, inviteTitle } = require('../utils/rooms');
const { updateEventLocation, parseEventIds } = require('../utils/calendarService');
const { parseDateOnly, schoolTodayDateOnly } = require('../utils/tutoringScope');

// Moves every invite the teacher already sent for `date` to the new room.
// Reports instead of throwing: the room change is already saved, and a
// teacher who never connected Calendar shouldn't see it fail.
async function moveInvites(teacherId, date, room) {
  const requests = await TutoringRequest.findAll({
    where: { TeacherId: teacherId, date, status: 'active' },
    attributes: ['calendar_event_id'],
    raw: true
  });
  // Several requests share one event (one per lunch chunk), so patch each once.
  const eventIds = [...new Set(requests.flatMap(r => parseEventIds(r.calendar_event_id)).filter(Boolean))];
  if (eventIds.length === 0) return { events: 0, updated: 0, ok: true, error: null };
  const teacher = await Teacher.findByPk(teacherId, { attributes: ['last_name'], raw: true });
  const summary = inviteTitle(teacher.last_name, room);

  let updated = 0;
  const errors = [];
  for (const eventId of eventIds) {
    try {
      const { action } = await updateEventLocation(teacherId, eventId, roomLabel(room), summary);
      if (action === 'updated') updated += 1;
    } catch (err) {
      errors.push(err.message);
    }
  }
  return { events: eventIds.length, updated, ok: errors.length === 0, error: errors[0] || null };
}

function readDate(req, res) {
  const date = parseDateOnly(req.params.date || req.query.date);
  if (!date) {
    res.status(400).json({ msg: 'date must be formatted YYYY-MM-DD' });
    return null;
  }
  return date;
}

// @route   GET api/rooms?date=YYYY-MM-DD
// @desc    The signed-in teacher's room on a date: { date, room, defaultRoom, overridden }
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const date = readDate(req, res);
    if (!date) return;
    res.json({ date, ...(await roomFor(req.teacher.id, date)) });
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// @route   GET api/rooms/tutors[?date=YYYY-MM-DD]
// @desc    Tutors a teacher can send students to: [{ id, first_name,
//          last_name, subject }], plus each one's `room` that day when a
//          date is given. Excludes the caller, so a tutor booking their own
//          sessions isn't offered themselves.
// @access  Private
router.get('/tutors', auth, async (req, res) => {
  try {
    let date = null;
    if (req.query.date !== undefined) {
      date = readDate(req, res);
      if (!date) return;
    }
    const tutors = await Teacher.findAll({
      where: { is_tutor: true, active: true },
      attributes: ['id', 'first_name', 'last_name', 'subject'],
      order: [['subject', 'ASC'], ['last_name', 'ASC']],
      raw: true
    });
    const others = tutors.filter(t => t.id !== req.teacher.id);
    if (!date) return res.json(others);
    res.json(await Promise.all(others.map(async (t) => ({ ...t, room: (await roomFor(t.id, date)).room }))));
  } catch (err) {
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

// @route   PUT api/rooms/:date
// @desc    Set the signed-in teacher's room for one date ({ room }). A blank
//          room, or their default room, removes the override. Already-sent
//          calendar invites for that date are moved to the new room.
// @access  Private - own room only, today or later
router.put('/:date', auth, async (req, res) => {
  try {
    const date = readDate(req, res);
    if (!date) return;
    // DATEONLY strings compare correctly as strings.
    if (date < schoolTodayDateOnly()) {
      return res.status(400).json({ msg: 'You can only change the room for today or a later date' });
    }

    const teacherId = req.teacher.id;
    const before = await roomFor(teacherId, date);
    const room = normalizeRoom(req.body?.room);

    if (!room || room === before.defaultRoom) {
      await RoomOverride.destroy({ where: { TeacherId: teacherId, date } });
    } else {
      const existing = await RoomOverride.findOne({ where: { TeacherId: teacherId, date } });
      if (existing) await existing.update({ room });
      else await RoomOverride.create({ TeacherId: teacherId, date, room });
    }

    const after = await roomFor(teacherId, date);
    const calendarUpdate = after.room === before.room
      ? { events: 0, updated: 0, ok: true, error: null }
      : await moveInvites(teacherId, date, after.room);

    res.json({ date, ...after, calendarUpdate });
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ msg: err.message });
    console.error(err.message);
    res.status(500).send('Server Error');
  }
});

module.exports = router;
