import { clearOwnLunch, hasBookableLunch } from './lunches';

const none = { A: false, B: false, C: false, D: false };

describe('clearOwnLunch', () => {
  it('unchecks the student\'s lunch if it was checked before they were picked', () => {
    expect(clearOwnLunch({ ...none, A: true, C: true }, 'C')).toEqual({ ...none, A: true });
  });

  it('leaves the other lunches alone', () => {
    const lunches = { ...none, A: true, B: true };
    expect(clearOwnLunch(lunches, 'D')).toBe(lunches);
  });

  it('changes nothing when the student has no known lunch', () => {
    const lunches = { ...none, C: true };
    expect(clearOwnLunch(lunches, null)).toBe(lunches);
  });
});

describe('hasBookableLunch', () => {
  it('does not count the student\'s own lunch', () => {
    expect(hasBookableLunch({ ...none, B: true }, 'B')).toBe(false);
  });

  it('counts any other checked lunch', () => {
    expect(hasBookableLunch({ ...none, A: true, B: true }, 'B')).toBe(true);
  });

  it('is false when nothing is checked', () => {
    expect(hasBookableLunch(none, null)).toBe(false);
  });
});
