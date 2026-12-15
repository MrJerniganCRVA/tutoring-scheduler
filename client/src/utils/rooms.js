// "103" -> "Room 103"; names ("Library") are shown as they are. Matches
// roomLabel() in server/utils/rooms.js, which writes calendar invites.
export const roomLabel = (room) => (room ? (/^\d/.test(room) ? `Room ${room}` : room) : '');

// "Vandy (Room 103)", or just "Vandy" when no room is known.
export const withRoom = (name, room) => (room ? `${name} (${roomLabel(room)})` : name);
