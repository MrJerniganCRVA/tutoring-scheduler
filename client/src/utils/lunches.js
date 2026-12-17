// A student can't be requested during their own lunch, so that box is
// disabled in the form. A box checked before the student was picked would
// otherwise stay checked (and greyed out, so it can't be unchecked) and get
// sent with the request.
export const clearOwnLunch = (lunches, studentLunch) => {
  if (!studentLunch || !lunches[studentLunch]) return lunches;
  return { ...lunches, [studentLunch]: false };
};

// True if at least one lunch other than the student's own is checked.
export const hasBookableLunch = (lunches, studentLunch) =>
  Object.entries(lunches).some(([period, checked]) => checked && period !== studentLunch);
