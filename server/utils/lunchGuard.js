const LUNCH_PERIODS = ['A', 'B', 'C', 'D'];

// A student's lunch is their RR teacher's lunch (same rule as reshapeStudent
// in utils/enrollments). Returns null when the student has no RR teacher or
// that teacher has no lunch set, so those students can still be booked.
async function getStudentLunch(studentId, { Enrollment, Teacher }) {
  const rr = await Enrollment.findOne({
    where: { StudentId: studentId, period: 'RR' },
    include: [{ model: Teacher, attributes: ['id', 'lunch'] }]
  });
  const lunch = rr && rr.Teacher ? rr.Teacher.lunch : null;
  return LUNCH_PERIODS.includes(lunch) ? lunch : null;
}

// Returns the student's own lunch if the request books them during it,
// otherwise null. `lunches` is the request body's { A, B, C, D } object.
// Any truthy value counts, because that is what POST /api/tutoring books.
function ownLunchConflict(lunches, studentLunch) {
  if (!studentLunch || !lunches || typeof lunches !== 'object') return null;
  return lunches[studentLunch] ? studentLunch : null;
}

module.exports = { LUNCH_PERIODS, getStudentLunch, ownLunchConflict };
