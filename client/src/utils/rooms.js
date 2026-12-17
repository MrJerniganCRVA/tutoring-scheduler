// "103" -> "Room 103"; names ("Library") are shown as they are. Matches
// roomLabel() in server/utils/rooms.js, which writes calendar invites.
export const roomLabel = (room) => (room ? (/^\d/.test(room) ? `Room ${room}` : room) : '');

// "Vandy (Math)" in the booking form's tutor list; the first name is added
// only when two tutors share a last name.
export const tutorLabel = (tutor, tutors = []) => {
  const shared = tutors.filter(t => t.last_name === tutor.last_name).length > 1;
  const name = shared ? `${tutor.first_name} ${tutor.last_name}` : tutor.last_name;
  return `${name} (${tutor.subject})`;
};

// "Vandy (Room 103)", or just "Vandy" when no room is known.
export const withRoom = (name, room) => (room ? `${name} (${roomLabel(room)})` : name);
