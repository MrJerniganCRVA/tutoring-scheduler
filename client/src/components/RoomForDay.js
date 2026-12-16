import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Snackbar,
  TextField,
  Typography
} from '@mui/material';
import apiService from '../utils/apiService';
import { useTutoring } from '../contexts/TutoringContext';
import { roomLabel, tutorLabel } from '../utils/rooms';
import { toDateOnly, todayDateOnly } from '../utils/dates';

const asDateOnly = (date) => (typeof date === 'string' ? date : toDateOnly(date));
const parseDateOnly = (value) => {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
};

// "Your room: Room 103 [Default] [Change] [Math Tutor]"
//
// On the booking forms (onTutorChange given) each tutor gets a chip: tapping
// it sends the students to that tutor instead, and the line shows the tutor's
// room. Tapping it again books them with you.
//
// Teachers who stay in their own room never touch this: the default room is
// used automatically. A teacher tutoring somewhere else that day changes it
// here, which covers every booking they have that day and moves any calendar
// invites already sent.
const RoomForDay = ({ date, sx, tutorId = null, onTutorChange }) => {
  const { refreshSessions } = useTutoring();
  const dateOnly = date ? asDateOnly(date) : null;
  const [info, setInfo] = useState(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });
  const [tutors, setTutors] = useState([]);
  const offerTutors = Boolean(onTutorChange);

  const load = useCallback(async () => {
    if (!dateOnly) return;
    try {
      const response = await apiService.getRoom(dateOnly);
      setInfo(response.data);
    } catch (e) {
      console.error('error loading room', e);
      setInfo(null);
    }
  }, [dateOnly]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!offerTutors || !dateOnly) return;
    apiService.getTutors(dateOnly)
      .then(response => setTutors(response.data))
      .catch(e => {
        console.error('error loading tutors', e);
        setTutors([]);
      });
  }, [offerTutors, dateOnly]);

  const tutor = tutors.find(t => t.id === tutorId) || null;

  if (!dateOnly || !info) return null;

  const isToday = dateOnly === todayDateOnly();
  const longDate = parseDateOnly(dateOnly).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  const openDialog = () => {
    setDraft(info.room || '');
    setError(null);
    setOpen(true);
  };

  const save = async (room) => {
    setSaving(true);
    setError(null);
    try {
      const response = await apiService.setRoom(dateOnly, room);
      const { calendarUpdate, ...next } = response.data;
      setInfo(next);
      setOpen(false);
      if (calendarUpdate && !calendarUpdate.ok) {
        setSnackbar({
          open: true,
          message: "Room saved, but some invites couldn't be updated. Update them in Google Calendar.",
          severity: 'error'
        });
      } else {
        const updated = calendarUpdate?.updated || 0;
        setSnackbar({
          open: true,
          message: updated > 0
            ? `Room updated. ${updated} invite${updated === 1 ? '' : 's'} updated.`
            : 'Room updated.',
          severity: 'success'
        });
      }
      refreshSessions();
    } catch (e) {
      setError(apiService.formatError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box sx={{ my: 1, ...sx }}>
      <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
        {tutor ? (
          <Typography variant="body2" color="text.secondary">
            {`${tutorLabel(tutor, tutors)}'s room:`}{' '}
            <strong>{tutor.room ? roomLabel(tutor.room) : 'not set'}</strong>
          </Typography>
        ) : (
          <>
            <Typography variant="body2" color="text.secondary">
              {isToday ? 'Your room today:' : 'Your room:'}{' '}
              <strong>{info.room ? roomLabel(info.room) : 'not set'}</strong>
            </Typography>
            {info.room && (
              <Chip label={info.overridden ? 'Changed' : 'Default'} variant="outlined" size="small" />
            )}
            <Button size="small" variant="outlined" onClick={openDialog}>
              {info.room ? 'Change' : 'Set room'}
            </Button>
          </>
        )}
        {offerTutors && tutors.map(t => {
          const selected = t.id === tutorId;
          return (
            <Chip
              key={t.id}
              label={tutorLabel(t, tutors)}
              size="small"
              variant={selected ? 'filled' : 'outlined'}
              color={selected ? 'primary' : 'default'}
              onClick={() => onTutorChange(selected ? null : t.id)}
              aria-pressed={selected}
            />
          );
        })}
      </Box>

      <Dialog open={open} onClose={() => !saving && setOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>
          Change room
          <Typography variant="body2" color="text.secondary">{longDate}</Typography>
        </DialogTitle>
        <DialogContent dividers>
          <TextField
            autoFocus
            fullWidth
            label="Room"
            placeholder="e.g. 103 or Library"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') save(draft); }}
            inputProps={{ maxLength: 40 }}
            disabled={saving}
          />
          {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
        </DialogContent>
        <DialogActions>
          {info.overridden && info.defaultRoom && (
            <Button onClick={() => save('')} disabled={saving} sx={{ mr: 'auto' }}>
              Use default
            </Button>
          )}
          <Button onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>
          <Button variant="contained" onClick={() => save(draft)} disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={6000}
        onClose={() => setSnackbar(prev => ({ ...prev, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert onClose={() => setSnackbar(prev => ({ ...prev, open: false }))} severity={snackbar.severity} sx={{ width: '100%' }}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default RoomForDay;
