const { Op } = require('sequelize');
const Teacher = require('../models/Teacher');
const RoomOverride = require('../models/RoomOverride');
const schoolSettings = require('./schoolSettings');

// A teacher's room on a date is their override for that date if they set one,
// otherwise their default room. Worked out when read rather than copied onto
// each booking, so a room change reaches every booking that day (and the RR
// boards) at once, and nothing has to be kept in sync.

const MAX_ROOM_LENGTH = 40;

// Teachers type "103", "Room 103" or "library". Stored without the "Room"
// prefix so roomLabel() can add it back consistently. Blank means no room.
function normalizeRoom(value) {
  if (value === null || value === undefined) return null;
  const room = String(value).trim().replace(/\s+/g, ' ').replace(/^room\s*/i, '');
  if (!room) return null;
  if (room.length > MAX_ROOM_LENGTH) {
    throw Object.assign(new Error(`Room must be ${MAX_ROOM_LENGTH} characters or fewer`), { status: 400 });
  }
  return room;
}

// "103" -> "Room 103"; names ("Library") are shown as they are.
const roomLabel = (room) => (room ? (/^\d/.test(room) ? `Room ${room}` : room) : null);

// Calendar invite title: "<calendarEventPrefix> - Vandy (Room 103)", or
// "<calendarEventPrefix> - Vandy" when the teacher has no room. The prefix is a
// school setting ("RR Tutoring" by default).
const inviteTitle = (lastName, room) =>
  `${schoolSettings.get('calendarEventPrefix')} - ${lastName}${room ? ` (${roomLabel(room)})` : ''}`;

// { room, defaultRoom, overridden } for one teacher on one date.
async function roomFor(teacherId, date) {
  const [teacher, override] = await Promise.all([
    Teacher.findByPk(teacherId, { attributes: ['default_room'], raw: true }),
    RoomOverride.findOne({ where: { TeacherId: teacherId, date }, attributes: ['room'], raw: true })
  ]);
  const defaultRoom = teacher?.default_room || null;
  return { room: override?.room || defaultRoom, defaultRoom, overridden: Boolean(override) };
}

// Adds `room` (the tutoring teacher's room that day) to lean request objects
// (utils/tutoringQueries.js toLeanRequest). Two queries however many rows.
async function attachRooms(requests) {
  const list = Array.isArray(requests) ? requests : [requests];
  const rows = list.filter(r => r && r.TeacherId != null);
  if (rows.length === 0) return requests;

  const teacherIds = [...new Set(rows.map(r => r.TeacherId))];
  const dates = [...new Set(rows.map(r => r.date))];
  const [teachers, overrides] = await Promise.all([
    Teacher.findAll({ where: { id: teacherIds }, attributes: ['id', 'default_room'], raw: true }),
    RoomOverride.findAll({
      where: { TeacherId: teacherIds, date: { [Op.in]: dates } },
      attributes: ['TeacherId', 'date', 'room'],
      raw: true
    })
  ]);
  const defaults = new Map(teachers.map(t => [t.id, t.default_room || null]));
  const byDay = new Map(overrides.map(o => [`${o.TeacherId}|${o.date}`, o.room]));

  for (const r of rows) {
    r.room = byDay.get(`${r.TeacherId}|${r.date}`) || defaults.get(r.TeacherId) || null;
  }
  return requests;
}

module.exports = { normalizeRoom, roomLabel, inviteTitle, roomFor, attachRooms, MAX_ROOM_LENGTH };
