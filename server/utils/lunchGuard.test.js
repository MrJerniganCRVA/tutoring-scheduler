// Run with `npm test` in server/ (Node's built-in test runner, no extra packages).
const test = require('node:test');
const assert = require('node:assert/strict');
const { getStudentLunch, ownLunchConflict } = require('./lunchGuard');

test('flags a request that includes the student\'s own lunch', () => {
  assert.equal(ownLunchConflict({ A: false, B: true, C: true, D: false }, 'C'), 'C');
});

test('flags a request that is only the student\'s own lunch', () => {
  assert.equal(ownLunchConflict({ A: true, B: false, C: false, D: false }, 'A'), 'A');
});

test('allows a request that avoids the student\'s own lunch', () => {
  assert.equal(ownLunchConflict({ A: true, B: true, C: false, D: false }, 'C'), null);
});

test('allows any lunch when the student has no known lunch', () => {
  assert.equal(ownLunchConflict({ A: true, B: true, C: true, D: true }, null), null);
});

test('treats any truthy value as booked, the same way the create does', () => {
  assert.equal(ownLunchConflict({ D: 1 }, 'D'), 'D');
  assert.equal(ownLunchConflict({ D: 'true' }, 'D'), 'D');
});

test('handles a missing lunches object', () => {
  assert.equal(ownLunchConflict(undefined, 'B'), null);
});

// Stand-ins for the Sequelize models, recording the query they were given.
function fakeModels(row) {
  const calls = [];
  const Teacher = { name: 'Teacher' };
  const Enrollment = {
    findOne: async (query) => { calls.push(query); return row; }
  };
  return { Enrollment, Teacher, calls };
}

test('reads the student\'s lunch from their RR teacher', async () => {
  const { Enrollment, Teacher, calls } = fakeModels({ Teacher: { lunch: 'B' } });
  assert.equal(await getStudentLunch(42, { Enrollment, Teacher }), 'B');
  assert.deepEqual(calls[0].where, { StudentId: 42, period: 'RR' });
  assert.equal(calls[0].include[0].model, Teacher);
});

test('returns null when the student has no RR teacher', async () => {
  const { Enrollment, Teacher } = fakeModels(null);
  assert.equal(await getStudentLunch(42, { Enrollment, Teacher }), null);
});

test('returns null when the RR teacher has no lunch set', async () => {
  const { Enrollment, Teacher } = fakeModels({ Teacher: { lunch: null } });
  assert.equal(await getStudentLunch(42, { Enrollment, Teacher }), null);
});
