import React, { useEffect, useState } from 'react';
import { Box, Checkbox, FormControlLabel, Radio, RadioGroup } from '@mui/material';
import apiService from '../utils/apiService';
import { tutorLabel } from '../utils/rooms';

// "Send to a tutor" on the booking forms. Unchecked (the default) books the
// students with you, as always. Checking it lists the tutors, with the first
// one picked, and sends the students to the chosen tutor instead. Nothing
// renders until a tutor exists.
const TutorPicker = ({ value, onChange, disabled, sx }) => {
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

  const checked = value != null;

  return (
    <Box sx={sx}>
      <FormControlLabel
        control={
          <Checkbox
            checked={checked}
            onChange={(e) => onChange(e.target.checked ? tutors[0].id : null)}
            disabled={disabled}
          />
        }
        label="Send to a tutor"
      />
      {checked && (
        <RadioGroup
          value={String(value)}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label="Tutor"
          sx={{ ml: 4 }}
        >
          {tutors.map(t => (
            <FormControlLabel
              key={t.id}
              value={String(t.id)}
              control={<Radio size="small" disabled={disabled} />}
              label={tutorLabel(t, tutors)}
            />
          ))}
        </RadioGroup>
      )}
    </Box>
  );
};

export default TutorPicker;
