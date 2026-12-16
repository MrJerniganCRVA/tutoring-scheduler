// "103" -> "Room 103"; names ("Library") are shown as they are. Matches
// roomLabel() in server/utils/rooms.js, which writes calendar invites.
export const roomLabel = (room) => (room ? (/^\d/.test(room) ? `Room ${room}` : room) : '');

// "Math Tutor" on the booking chip; the last name is added only when two
// tutors share a subject.
export const tutorLabel = (tutor, tutors = []) => {
  const label = `${tutor.subject} Tutor`;
  const shared = tutors.filter(t => t.subject === tutor.subject).length > 1;
  return shared ? `${label} (${tutor.last_name})` : label;
};

// "Vandy (Room 103)", or just "Vandy" when no room is known.
export const withRoom = (name, room) => (room ? `${name} (${roomLabel(room)})` : name);
