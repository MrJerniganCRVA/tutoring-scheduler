import React, {useState, useEffect} from 'react';
import{
    Box,
    Typography,
    Paper,
    Button,
    Alert,
    CircularProgress
} from '@mui/material';
import { useNavigate } from 'react-router-dom';
import GoogleIcon from '@mui/icons-material/Google';
import { useAuth } from '../contexts/AuthContext';
import { useSettings, appTitle } from '../contexts/SettingsContext';

const API_URL = process.env.REACT_APP_API_BASE_URL || 'http://localhost:5000';

const Login = () =>{
    const [error, setError] = useState('');
    const navigate = useNavigate();
    const { currentUser, authLoading } = useAuth();
    const { settings } = useSettings();

    //check for errors in url params
    useEffect(()=>{
        const urlParams = new URLSearchParams(window.location.search);
        const authError = urlParams.get('error');
        if(authError==='auth_failed'){
            setError('Authentication failed. Please make sure you are logging in with school email');
        }
    }, []);

    //AuthProvider already resolved the session, so react to its state instead of
    //re-fetching here. The duplicate calls were draining the auth rate limiter.
    useEffect(()=>{
        if(!authLoading && currentUser){
            navigate('/dashboard', { replace: true });
        }
    }, [authLoading, currentUser, navigate]);

    const handleGoogleLogin = () => {
        //redirect to backend
        window.location.href=`${API_URL}/auth/google`;
    };
    if(authLoading || currentUser){
        return(
            <Box sx={{display:'flex', justifyContent:'center', minHeight:'100vh'}}>
                <CircularProgress />
            </Box>
        );
    }
    return (
        <Box sx={{
            minHeight:'60vh',
            display:'flex',
            justifyContent:'center',
            alignItems:'center',
            backgroundColor: '#f5f5f5'


        }}>
            <Paper elevation={3} sx={{ p:3, width:'85%', maxWidth:380, textAlign:'center'}}>
                <Typography variant="h4" component="h1" gutterBottom>
                    {appTitle(settings)}
                </Typography>
                <Typography variant="body1" color="text.secondary" sx={{mb:3}}>
                    Sign in with your {settings.schoolName ? `${settings.schoolName} ` : 'school '}Google account to use the tutoring app.
                </Typography>
                {error && <Alert severity="error" sx={{mb:2}}>{error}</Alert>}
                <Button 
                    variant="contained"
                    color="primary"
                    fullWidth
                    size="large"
                    startIcon={<GoogleIcon />}
                    onClick={handleGoogleLogin}
                    sx={{
                        py:1.2,
                        textTransform: 'none',
                        fontSize:'16px',
                        '&:hover':{
                            backgroundColor:'#79c1f1',
                            color:'#222222'
                        }
                    }}
                >
                    Sign In With Google
                </Button>
                <Typography variant="caption" color="text.secondary" sx={{mt:3, display:'block'}}>
                    Only {settings.schoolName ? `${settings.schoolName} ` : ''}teachers can sign in.
                </Typography>
            </Paper>
        </Box>
    )
};
export default Login;