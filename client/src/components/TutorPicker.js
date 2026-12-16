import React, { useEffect, useState } from 'react';
import { Box, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import apiService from '../utils/apiService';
import { tutorLabel } from '../utils/rooms';

// "Tutoring with: [Me] [Math Tutor]" - the first row of the booking forms.
// "Me" books the students with you, as always; a tutor sends them to that
// tutor instead. Nothing renders until a tutor exists.
const TutorPicker = ({ value, onChange, disabled }) => {
  const [tutors, setTutors] = useState([]);

  useEffect(() => {
    apiService.getTutors()
      .then(response => setTutors(response.data))
      .catch(e => {
        console.error('error loading tutors', e);
        setTutors([]);
      });
  }, []);

  if (tutors.length === 0) return null;

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1, mb: 1 }}>
      <Typography variant="body2" color="text.secondary">Tutoring with:</Typography>
      <ToggleButtonGroup
        size="small"
        exclusive
        value={value ?? 'me'}
        onChange={(e, next) => { if (next !== null) onChange(next === 'me' ? null : next); }}
        aria-label="Who is tutoring"
        disabled={disabled}
      >
        <ToggleButton value="me">Me</ToggleButton>
        {tutors.map(t => (
          <ToggleButton key={t.id} value={t.id}>{tutorLabel(t, tutors)}</ToggleButton>
        ))}
      </ToggleButtonGroup>
    </Box>
  );
};

export default TutorPicker;
