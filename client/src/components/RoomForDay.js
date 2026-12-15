import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  Typography
} from '@mui/material';
import { format } from 'date-fns';
import apiService from '../utils/apiService';
import { useTutoring } from '../contexts/TutoringContext';
import { roomLabel } from '../utils/rooms';
import { toDateOnly } from '../utils/dates';

const asDateOnly = (date) => (typeof date === 'string' ? date : toDateOnly(date));
const parseDateOnly = (value) => {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
};

// "Your room on Thu, Dec 17: Room 103 (default) · Change"
//
// Teachers who stay in their own room never touch this: the default room is
// used automatically. A teacher tutoring somewhere else that day changes it
// here, which covers every booking they have that day and moves any calendar
// invites already sent.
const RoomForDay = ({ date, sx }) => {
  const { refreshSessions } = useTutoring();
  const dateOnly = date ? asDateOnly(date) : null;
  const [info, setInfo] = useState(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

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
    setResult(null);
    load();
  }, [load]);

  if (!dateOnly || !info) return null;

  const dayLabel = format(parseDateOnly(dateOnly), 'EEE, MMM d');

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
      setResult(calendarUpdate);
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
        <Typography variant="body1">
          Your room on {dayLabel}:{' '}
          <strong>{info.room ? roomLabel(info.room) : 'not set'}</strong>
          {info.room && (info.overridden ? ' (changed for this day)' : ' (default)')}
        </Typography>
        <Button size="small" variant="text" onClick={openDialog}>
          {info.room ? 'Change' : 'Set room'}
        </Button>
      </Box>

      {!info.room && (
        <Alert severity="warning" sx={{ mt: 1 }}>
          You have no room set, so RR teachers and calendar invites won't say where to send students.
        </Alert>
      )}
      {result && result.events > 0 && (
        <Alert severity={result.ok ? 'success' : 'warning'} sx={{ mt: 1 }} onClose={() => setResult(null)}>
          {result.ok
            ? `Moved ${result.updated} calendar invite${result.updated === 1 ? '' : 's'} to the new room. Students get an email with the change.`
            : `The room changed in the app, but some calendar invites could not be updated (${result.error}). Update the location in Google Calendar yourself.`}
        </Alert>
      )}

      <Dialog open={open} onClose={() => !saving && setOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>Room on {dayLabel}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 2 }}>
            Applies to all your tutoring on this day. Invites you already sent are updated for you.
          </Typography>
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
              Use my default ({roomLabel(info.defaultRoom)})
            </Button>
          )}
          <Button onClick={() => setOpen(false)} disabled={saving}>Cancel</Button>
          <Button variant="contained" onClick={() => save(draft)} disabled={saving}>
            {saving ? 'Saving...' : 'Save'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default RoomForDay;
