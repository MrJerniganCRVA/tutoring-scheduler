// Update src/components/Dashboard.js
import React, { useEffect, useState } from 'react';
import { Box, Typography, Alert, CircularProgress, Button } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import TutoringRequestListSimple from './TutoringRequestListSimple';
import RaptorRotationEvents from './RaptorRotationEvents';
import { useSettings } from '../contexts/SettingsContext';
import CoverageDialog from './CoverageDialog';
import RoomForDay from './RoomForDay';
import { todayDateOnly } from '../utils/dates';
import { useTutoring } from '../contexts/TutoringContext';
import { useAuth } from '../contexts/AuthContext';

const RaptorRotation = () => {
  const { settings } = useSettings();
  const navigate = useNavigate();
  const { loading, error} = useTutoring();
  const { currentUser, authLoading } = useAuth();
  const [coverageOpen, setCoverageOpen] = useState(false);

  useEffect(() => {
    // Wait for the session to resolve before deciding. Reading localStorage
    // directly used to bounce a signed-in teacher to the login page whenever
    // they opened /dashboard straight from a URL, because AuthProvider hadn't
    // written the id yet.
    if (authLoading) return;
    if (!currentUser) {
      navigate('/select-teacher', { replace: true });
    }
  }, [authLoading, currentUser, navigate]);


  if (authLoading || loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 4 }}>
        <CircularProgress />
      </Box>
    );
  }
  
  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, mb: 1 }}>
        <Typography variant="h4" component="h1">
          Leaving {settings.homeroomShortLabel} Today
        </Typography>
        <Button variant="outlined" onClick={() => setCoverageOpen(true)}>
          Are you covering today?
        </Button>
      </Box>
      <CoverageDialog open={coverageOpen} onClose={() => setCoverageOpen(false)} />
      
      {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}

      <RaptorRotationEvents  />
      <Typography variant="h4" component="h1" gutterBottom>
        Coming For Tutoring
      </Typography>
      <RoomForDay date={todayDateOnly()} sx={{ mb: 2 }} />
      <TutoringRequestListSimple />
    </Box>
  );
};

export default RaptorRotation;

