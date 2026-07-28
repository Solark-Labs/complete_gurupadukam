import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAppContext } from '../context/AppContext';
import { LOGO_URL } from '../constants';
import { Mail, Lock, Phone, ArrowRight, ShieldCheck, Key, CheckCircle, Smartphone, User, Briefcase, HelpCircle, Flame, HeartHandshake, Sparkles, Award, Globe, BookOpen, Star, Sun, MapPin } from 'lucide-react';
import { auth } from '../src/firebase';
import { RecaptchaVerifier, signInWithPhoneNumber, ConfirmationResult } from 'firebase/auth';

export const Login: React.FC = () => {
  const { user, language, setLanguage, t, loginWithEmail, loginWithOtp, loginWithEmailOtp, loginWithGoogle, loginWithFirebasePhoneToken, registerUser, error, isLoading } = useAppContext();
  const navigate = useNavigate();
  const locationState = useLocation();

  // Auth Mode: 'login' | 'register'
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');

  // Selected Role: 'devotee' | 'purohit' | 'admin' | 'artisan'
  const [loginRole, setLoginRole] = useState<'devotee' | 'purohit' | 'admin' | 'artisan'>('devotee');
  
  // Devotee Login Methods: 'email-otp' | 'email-password'
  const [devoteeMethod, setDevoteeMethod] = useState<'email-otp' | 'email-password'>('email-otp');

  // Multi-Factor Authentication Challenge State for Partners
  const [totpRequired, setTotpRequired] = useState(false);
  const [totpToken, setTotpToken] = useState('');

  // Login Form Input States
  const [email, setEmail] = useState('devotee@gurupadukam.com');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('9876543200');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);

  // Email Magic OTP States
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailOtpCode, setEmailOtpCode] = useState('');
  const [emailOtpSending, setEmailOtpSending] = useState(false);

  // Registration Email OTP States
  const [regEmailOtpSent, setRegEmailOtpSent] = useState(false);
  const [regEmailOtpCode, setRegEmailOtpCode] = useState('');
  const [regEmailOtpSending, setRegEmailOtpSending] = useState(false);

  // OTP Resend Countdown Timer (in seconds)
  const [resendTimer, setResendTimer] = useState<number>(0);

  React.useEffect(() => {
    let interval: any = null;
    if (resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [resendTimer]);

  // Registration Form Input States
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regLocation, setRegLocation] = useState('Hyderabad');
  const [regSpecialization, setRegSpecialization] = useState('Satyanarayana Vratam, Griha Pravesham');

  // Local Alerts State
  const [localError, setLocalError] = useState<string | null>(null);
  const [localSuccess, setLocalSuccess] = useState<string | null>(null);
  const [simulatedCode, setSimulatedCode] = useState<string | null>(null);

  const from = (locationState.state as any)?.from || '/';

  React.useEffect(() => {
    if (user) {
      navigate(from, { replace: true });
    }
  }, [user, navigate, from]);

  // --- Real Google Identity Services Sign-In ---
  // GOOGLE_CLIENT_ID comes from frontend/.env.local (VITE_GOOGLE_CLIENT_ID). Until that's set,
  // we show a clearly-disabled placeholder instead of a button that silently does nothing.
  const GOOGLE_CLIENT_ID = (import.meta as any).env?.VITE_GOOGLE_CLIENT_ID as string | undefined;
  const googleBtnRef = useRef<HTMLDivElement>(null);

  const handleGoogleCredential = useCallback(async (response: any) => {
    if (!response?.credential) {
      setLocalError(language === 'te' ? 'Google ప్రమాణీకరణ విఫలమైంది.' : 'Google authentication did not return a valid credential.');
      return;
    }
    setLocalError(null);
    const success = await loginWithGoogle(response.credential);
    if (!success) {
      setLocalError(language === 'te' ? 'Google ద్వారా సైన్ ఇన్ విఫలమైంది.' : 'Sign-in with Google failed. Please try again or use another login method.');
    }
    // Successful login sets `user` in context; the effect above handles redirect.
  }, [loginWithGoogle, language]);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || loginRole !== 'devotee') return;
    let cancelled = false;

    const renderGoogleButton = () => {
      if (cancelled) return;
      const g = (window as any).google;
      if (!g?.accounts?.id) {
        // GIS script loads async (deferred) — poll briefly until it's ready.
        setTimeout(renderGoogleButton, 150);
        return;
      }
      g.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: handleGoogleCredential,
      });
      if (googleBtnRef.current) {
        googleBtnRef.current.innerHTML = '';
        g.accounts.id.renderButton(googleBtnRef.current, {
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          text: 'continue_with',
          logo_alignment: 'left',
          width: 320,
        });
      }
    };

    renderGoogleButton();
    return () => { cancelled = true; };
  }, [GOOGLE_CLIENT_ID, loginRole, authMode, handleGoogleCredential]);

  const resetFormStates = () => {
    setLocalError(null);
    setLocalSuccess(null);
    setOtpSent(false);
    setEmailOtpSent(false);
    setTotpRequired(false);
    setTotpToken('');
    setSimulatedCode(null);
  };

  const handlePartnerLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setLocalError(language === 'te' ? 'దయచేసి మీ నమోదిత ఈమెయిల్ మరియు పాస్‌వర్డ్ ఎంటర్ చేయండి.' : 'Please enter both your registered email address and password.');
      return;
    }
    setLocalError(null);
    setLocalSuccess(null);
    const result = await loginWithEmail(email, password, totpRequired ? totpToken : undefined);
    if (result && result.success) {
      navigate(from);
    } else if (result && result.mfaRequired) {
      setTotpRequired(true);
      setLocalSuccess(language === 'te' ? 'పాస్‌వర్డ్ అంగీకరించబడింది! ఆథెంటికేటర్ యాప్ నుండి 6 అంకెల కోడ్‌ను నమోదు చేయండి.' : 'Password accepted! Please enter the 6-digit code from your Authenticator app.');
    }
  };

  const handleSendPhoneOtp = async () => {
    if (!phone || phone.length < 10) {
      setLocalError(language === 'te' ? 'దయచేసి చెల్లుబాటు అయ్యే 10 అంకెల మొబైల్ నంబర్‌ను నమోదు చేయండి.' : 'Please enter a valid 10-digit mobile number.');
      return;
    }
    setLocalError(null);
    setLocalSuccess(null);
    setSimulatedCode(null);

    // Format phone to E.164 (+91XXXXXXXXXX)
    let formattedPhone = phone.trim().replace(/\D/g, '');
    if (formattedPhone.length === 10) formattedPhone = `+91${formattedPhone}`;
    else if (!formattedPhone.startsWith('+')) formattedPhone = `+${formattedPhone}`;

    try {
      // Clear old verifier instance if any
      if (recaptchaVerifierRef.current) {
        try {
          recaptchaVerifierRef.current.clear();
        } catch (e) {
          // ignore clear error
        }
        recaptchaVerifierRef.current = null;
      }

      // Initialize fresh Invisible reCAPTCHA verifier
      const verifier = new RecaptchaVerifier(auth, 'recaptcha-container', {
        size: 'invisible',
        callback: () => {
          // reCAPTCHA solved
        },
        'expired-callback': () => {
          setLocalError('reCAPTCHA session expired. Please click Get OTP again.');
        }
      });

      recaptchaVerifierRef.current = verifier;

      const confirmation = await signInWithPhoneNumber(auth, formattedPhone, verifier);
      setConfirmationResult(confirmation);
      setOtpSent(true);
      setResendTimer(30);
      setLocalSuccess(language === 'te' ? 'Firebase SMS ద్వారా OTP మీ మొబైల్‌కు పంపబడింది!' : 'OTP sent to your mobile via Firebase SMS! Check your phone messages.');
    } catch (firebaseErr: any) {
      console.error('Firebase Phone Auth Error:', firebaseErr);
      const errCode = firebaseErr.code || '';
      const errMsg = firebaseErr.message || String(firebaseErr);

      // Fallback to local server simulation if Firebase is blocked or domain unconfigured
      try {
        const res = await fetch('/api/auth/otp/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone, purpose: 'login' })
        });
        const data = await res.json();
        if (res.ok) {
          setOtpSent(true);
          setResendTimer(30);
          if (data.debugCode) {
            setSimulatedCode(data.debugCode);
          }
          setLocalSuccess(
            language === 'te'
              ? `OTP పంపబడింది! (Firebase: ${errCode || 'Simulation'}). కోడ్ చూడండి.`
              : `OTP Code generated (${errCode ? 'Firebase: ' + errCode : 'Simulation'}). Check code below.`
          );
        } else {
          setLocalError(data.message || (language === 'te' ? 'OTP కోడ్ పంపడం విఫలమైంది.' : `Failed to send OTP. Firebase Error: ${errMsg}`));
        }
      } catch (err) {
        setLocalError(`Firebase Error: ${errMsg}`);
      }
    }
  };

  const handleSendEmailOtp = async () => {
    if (!email || !email.includes('@')) {
      setLocalError(language === 'te' ? 'దయచేసి చెల్లుబాటు అయ్యే ఈమెయిల్ చిరునామాను నమోదు చేయండి.' : 'Please enter a valid email address.');
      return;
    }
    setEmailOtpSending(true);
    setLocalError(null);
    setLocalSuccess(null);
    try {
      const res = await fetch('/api/auth/email-login/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, purpose: 'login' })
      });
      const data = await res.json();
      if (res.ok) {
        setEmailOtpSent(true);
        setResendTimer(30);
        if (data.debugCode) {
          setSimulatedCode(data.debugCode);
        }
        setLocalSuccess(language === 'te' ? 'లాగిన్ కోడ్ పంపబడింది! మీ ఈమెయిల్ ఇన్‌బాక్స్ చూడండి.' : 'Login code sent! Please check your email inbox.');
      } else {
        setLocalError(data.message || (language === 'te' ? 'లాగిన్ కోడ్ పంపడం విఫలమైంది.' : 'Failed to send login code.'));
      }
    } catch (err) {
      setLocalError(language === 'te' ? 'సర్వర్‌కు కనెక్ట్ చేయడం వీలుపడలేదు.' : 'Unable to connect to server. Please check your internet connection.');
    } finally {
      setEmailOtpSending(false);
    }
  };

  const handlePhoneOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpSent) {
      setLocalError(language === 'te' ? 'కోడ్ కోసం దయచేసి మొదట "OTP పొందండి" బటన్‌ను క్లిక్ చేయండి.' : 'Please click "Get OTP" button first to receive your code.');
      return;
    }
    if (!otp) {
      setLocalError(language === 'te' ? 'దయచేసి 6 అంకెల OTP కోడ్‌ను నమోదు చేయండి.' : 'Please enter the 6-digit OTP code.');
      return;
    }
    setLocalError(null);

    if (confirmationResult) {
      try {
        const userCredential = await confirmationResult.confirm(otp);
        const idToken = await userCredential.user.getIdToken();
        const success = await loginWithFirebasePhoneToken(idToken);
        if (success) navigate(from);
      } catch (err: any) {
        console.error('Firebase OTP verification failed:', err);
        setLocalError(language === 'te' ? 'చెల్లని OTP కోడ్. దయచేసి మళ్లీ ప్రయత్నించండి.' : 'Invalid Firebase OTP code. Please check the code sent to your phone.');
      }
    } else {
      const success = await loginWithOtp(phone, otp, 'Devotee', 'user');
      if (success) navigate(from);
    }
  };

  const handleEmailOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailOtpSent) {
      setLocalError(language === 'te' ? 'కోడ్ కోసం దయచేసి మొదట "కోడ్ పొందండి" బటన్‌ను క్లిక్ చేయండి.' : 'Please click "Get Code" button first to receive your code.');
      return;
    }
    if (!emailOtpCode) {
      setLocalError(language === 'te' ? 'దయచేసి ఈమెయిల్‌కు వచ్చిన 6 అంకెల కోడ్‌ను నమోదు చేయండి.' : 'Please enter the 6-digit code sent to your email.');
      return;
    }
    setLocalError(null);
    const success = await loginWithEmailOtp(email, emailOtpCode);
    if (success) navigate(from);
  };

  const handleSendRegEmailOtp = async () => {
    if (!regEmail || !regEmail.includes('@')) {
      setLocalError(language === 'te' ? 'దయచేసి చెల్లుబాటు అయ్యే ఈమెయిల్ చిరునామాను నమోదు చేయండి.' : 'Please enter a valid email address.');
      return;
    }
    setRegEmailOtpSending(true);
    setLocalError(null);
    setLocalSuccess(null);
    try {
      const res = await fetch('/api/auth/email-login/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: regEmail, purpose: 'register' })
      });
      const data = await res.json();
      if (res.ok) {
        setRegEmailOtpSent(true);
        setResendTimer(30);
        if (data.debugCode) {
          setSimulatedCode(data.debugCode);
        }
        setLocalSuccess(language === 'te' ? 'రిజిస్ట్రేషన్ OTP కోడ్ ఈమెయిల్‌కు పంపబడింది! ఈమెయిల్ చెక్ చేయండి.' : 'Registration OTP sent! Please check your email inbox.');
      } else {
        setLocalError(data.message || 'Failed to send registration code.');
      }
    } catch (err) {
      setLocalError('Unable to connect to server.');
    } finally {
      setRegEmailOtpSending(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regName || !regEmail || !regPassword) {
      setLocalError(language === 'te' ? 'దయచేసి మీ పేరు, ఈమెయిల్ మరియు పాస్‌వర్డ్ నమోదు చేయండి.' : 'Please enter your full name, email address, and password.');
      return;
    }
    if (!regEmailOtpSent) {
      setLocalError(language === 'te' ? 'దయచేసి నమోదు చేయడానికి మొదట "కోడ్ పొందండి" బటన్‌ను క్లిక్ చేసి OTP కోడ్‌ను పొందండి.' : 'Please click "Get Code" first to receive your Email OTP verification code.');
      return;
    }
    if (!regEmailOtpCode) {
      setLocalError(language === 'te' ? 'దయచేసి ఈమెయిల్‌కు వచ్చిన 6 అంకెల OTP కోడ్‌ను నమోదు చేయండి.' : 'Please enter the 6-digit Email OTP code sent to your email.');
      return;
    }
    setLocalError(null);
    setLocalSuccess(null);

    let roleCode = 'user';
    if (loginRole === 'purohit') roleCode = 'purohit';
    else if (loginRole === 'admin') roleCode = 'admin';
    else if (loginRole === 'artisan') roleCode = 'cottage_partner';

    const res = await registerUser(
      regName,
      regEmail,
      regPassword,
      regPhone,
      roleCode,
      regLocation,
      regSpecialization,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      regEmailOtpCode
    );

    if (res && res.success) {
      if (res.pendingApproval) {
        setLocalSuccess(res.message || (language === 'te' ? 'మీ దరఖాస్తు స్వీకరించబడింది! త్వరిత పరిశీలన తర్వాత యాక్టివేట్ చేయబడుతుంది.' : 'Application received! Will be activated after verification.'));
      } else {
        navigate(from);
      }
    } else {
      setLocalError((res && res.message) || (language === 'te' ? 'నమోదు పూర్తి చేయడం వీలుపడలేదు. దయచేసి వివరాలను సరిచూసి మళ్లీ ప్రయత్నించండి.' : 'Registration could not be completed. Please try again.'));
    }
  };

  return (
    <div className="min-h-[90vh] flex items-center justify-center bg-gradient-to-br from-[#2D0B14] via-[#1A0308] to-[#3D0311] py-8 px-4 sm:px-6 lg:px-8 font-sans">
      <div id="recaptcha-container" />
      
      {/* Soft background ambient glow */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-[600px] h-[600px] rounded-full bg-gold/10 blur-3xl"></div>
        <div className="absolute -bottom-40 -left-40 w-[600px] h-[600px] rounded-full bg-maroon/30 blur-3xl"></div>
      </div>

      {/* Main Split-Screen Container */}
      <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch relative z-10 my-4">
        
        {/* ================= LEFT SIDE: FRIENDLY WELCOME & INFO PANEL ================= */}
        <div className="lg:col-span-5 bg-gradient-to-br from-[#3D0A17]/90 to-[#1F040B]/95 p-6 lg:p-8 border border-gold/30 rounded-3xl flex flex-col justify-between shadow-2xl relative">
          
          <div className="space-y-6">
            {/* Logo & Platform Name */}
            <div className="flex items-center gap-3.5">
              <img 
                src={LOGO_URL} 
                alt="Guru Padukam Logo" 
                className="w-14 h-14 rounded-full border-2 border-gold p-0.5 bg-white shadow-md shrink-0" 
              />
              <div>
                <h1 className="font-cinzel text-2xl font-black text-gold uppercase tracking-wider">
                  Guru Padukam
                </h1>
                <p className="text-xs text-gold-pale/80 font-sans">
                  గురు పాదుకం • Sacred Vedic Services
                </p>
              </div>
            </div>

            {/* Dynamic Welcome Card */}
            <div className="bg-white/5 border border-gold/20 rounded-2xl p-4 space-y-3">
              {loginRole === 'devotee' && (
                <>
                  <div className="flex items-center gap-2 text-gold font-bold text-sm font-cinzel">
                    <span>{t('welcomeDevoteeTitle')}</span>
                  </div>
                  <p className="text-xs text-gold-pale/85 leading-relaxed font-sans">
                    {t('welcomeDevoteeDesc')}
                  </p>
                </>
              )}

              {loginRole === 'purohit' && (
                <>
                  <div className="flex items-center gap-2 text-gold font-bold text-sm font-cinzel">
                    <span>{t('welcomePurohitTitle')}</span>
                  </div>
                  <p className="text-xs text-gold-pale/85 leading-relaxed font-sans">
                    {t('welcomePurohitDesc')}
                  </p>
                </>
              )}

              {loginRole === 'admin' && (
                <>
                  <div className="flex items-center gap-2 text-gold font-bold text-sm font-cinzel">
                    <span>{t('welcomeAdminTitle')}</span>
                  </div>
                  <p className="text-xs text-gold-pale/85 leading-relaxed font-sans">
                    {t('welcomeAdminDesc')}
                  </p>
                </>
              )}

              {loginRole === 'artisan' && (
                <>
                  <div className="flex items-center gap-2 text-gold font-bold text-sm font-cinzel">
                    <span>{t('welcomeArtisanTitle')}</span>
                  </div>
                  <p className="text-xs text-gold-pale/85 leading-relaxed font-sans">
                    {t('welcomeArtisanDesc')}
                  </p>
                </>
              )}
            </div>

            {/* 3 Simple Highlights */}
            <div className="space-y-3 text-xs text-gold-pale/90 font-sans">
              <div className="flex items-center gap-2.5">
                <CheckCircle className="w-4 h-4 text-gold shrink-0" />
                <span>{t('highlightOtp')}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <CheckCircle className="w-4 h-4 text-gold shrink-0" />
                <span>{t('highlightPurohits')}</span>
              </div>
              <div className="flex items-center gap-2.5">
                <CheckCircle className="w-4 h-4 text-gold shrink-0" />
                <span>{t('highlightBilingual')}</span>
              </div>
            </div>
          </div>

          {/* Simple Bottom Motto */}
          <div className="mt-8 pt-4 border-t border-gold/15 text-center">
            <p className="text-xs font-cinzel text-gold font-bold">
              ✦ ॐ శ్రీ గురుభ్యో నమః ✦
            </p>
            <p className="text-[11px] text-gold-pale/60 mt-0.5">
              Preserving Vedic Traditions & Serving Devotees Worldwide
            </p>
          </div>
        </div>

        {/* ================= RIGHT SIDE: EASY LOGIN / REGISTER PANEL ================= */}
        <div className="lg:col-span-7 bg-white/5 backdrop-blur-3xl p-6 sm:p-8 border border-white/15 rounded-3xl flex flex-col justify-between shadow-2xl relative">
          
          <div className="space-y-5">

            {/* Language Selection Bar */}
            <div className="bg-white/5 border border-gold/20 rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-gold-pale font-sans">
              <span className="font-semibold">{t('langLabel')}</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setLanguage('te')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all border ${language === 'te' ? 'bg-gold text-maroon border-gold font-black' : 'bg-transparent text-gold-pale/70 border-gold/20 hover:text-gold'}`}
                >
                  తెలుగు (Telugu)
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage('en')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all border ${language === 'en' ? 'bg-gold text-maroon border-gold font-black' : 'bg-transparent text-gold-pale/70 border-gold/20 hover:text-gold'}`}
                >
                  English
                </button>
              </div>
            </div>

            {/* IN-PAGE MODE TOGGLE TAB (SIGN IN <-> REGISTER) */}
            <div className="flex bg-black/40 border border-gold/25 p-1 rounded-xl font-cinzel text-xs font-bold">
              <button
                type="button"
                onClick={() => { setAuthMode('login'); resetFormStates(); }}
                className={`flex-1 py-2.5 rounded-lg transition-all ${authMode === 'login' ? 'bg-maroon text-gold shadow-md font-black' : 'text-gold-pale/60 hover:text-gold'}`}
              >
                🔐 {t('loginTitle')}
              </button>
              <button
                type="button"
                onClick={() => { setAuthMode('register'); resetFormStates(); }}
                className={`flex-1 py-2.5 rounded-lg transition-all ${authMode === 'register' ? 'bg-maroon text-gold shadow-md font-black' : 'text-gold-pale/60 hover:text-gold'}`}
              >
                ✨ {t('signUp')}
              </button>
            </div>

            {/* STEP 1: CHOOSE WHO YOU ARE (ROLE SELECTOR) */}
            <div>
              <label className="block text-xs font-bold text-gold-pale uppercase tracking-wider mb-2 font-cinzel">
                {t('selectRoleLabel')}
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => { setLoginRole('devotee'); resetFormStates(); setEmail('devotee@gurupadukam.com'); setPhone('9876543200'); }}
                  className={`p-2.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all text-xs font-bold ${
                    loginRole === 'devotee'
                      ? 'bg-maroon text-gold border-gold shadow-md font-black'
                      : 'bg-white/5 text-gold-pale/75 border-gold/15 hover:border-gold/40'
                  }`}
                >
                  <span className="text-base">👤</span>
                  <span>{t('loginRoleDevotee')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => { setLoginRole('purohit'); resetFormStates(); setEmail('priest@gurupadukam.com'); setPassword('admin123'); }}
                  className={`p-2.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all text-xs font-bold ${
                    loginRole === 'purohit'
                      ? 'bg-maroon text-gold border-gold shadow-md font-black'
                      : 'bg-white/5 text-gold-pale/75 border-gold/15 hover:border-gold/40'
                  }`}
                >
                  <span className="text-base">🕉️</span>
                  <span>{t('loginRolePurohit')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => { setLoginRole('admin'); resetFormStates(); setEmail('hyd@gurupadukam.com'); setPassword('admin123'); }}
                  className={`p-2.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all text-xs font-bold ${
                    loginRole === 'admin'
                      ? 'bg-maroon text-gold border-gold shadow-md font-black'
                      : 'bg-white/5 text-gold-pale/75 border-gold/15 hover:border-gold/40'
                  }`}
                >
                  <span className="text-base">🏢</span>
                  <span>{t('loginRoleAdmin')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => { setLoginRole('artisan'); resetFormStates(); setEmail('artisan@gurupadukam.com'); setPassword('admin123'); }}
                  className={`p-2.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all text-xs font-bold ${
                    loginRole === 'artisan'
                      ? 'bg-maroon text-gold border-gold shadow-md font-black'
                      : 'bg-white/5 text-gold-pale/75 border-gold/15 hover:border-gold/40'
                  }`}
                >
                  <span className="text-base">🎨</span>
                  <span>{t('loginRoleArtisan')}</span>
                </button>
              </div>
            </div>

            {/* ERROR & SUCCESS MESSAGES */}
            {(error || localError) && (
              <div className="bg-red-950/80 border border-red-500/60 p-3 rounded-xl text-xs text-red-200 font-semibold font-sans">
                ⚠️ {error || localError}
              </div>
            )}

            {localSuccess && (
              <div className="bg-emerald-950/70 border border-emerald-500/60 p-3 rounded-xl text-xs text-emerald-200 font-semibold font-sans">
                ✅ {localSuccess}
              </div>
            )}

            {/* =========================================================================
                VIEW 1: SIGN IN MODE (LOGIN FORM)
               ========================================================================= */}
            {authMode === 'login' && (
              <>
                {/* DEVOTEE LOGIN FORM (EASY OTP) */}
                {loginRole === 'devotee' && (
                  <div className="space-y-4 font-sans">
                    
                    {/* Devotee Login Method Selector: Email OTP & Email Password (Mobile OTP commented out) */}
                    <div className="flex bg-black/40 border border-gold/20 p-1 rounded-xl text-xs font-bold font-cinzel">
                      {/* Mobile OTP commented out per user request
                      <button
                        type="button"
                        onClick={() => { setDevoteeMethod('phone-otp'); resetFormStates(); }}
                        className={`flex-1 py-2 rounded-lg transition-all ${devoteeMethod === 'phone-otp' ? 'bg-maroon text-gold shadow-sm' : 'text-gold-pale/60 hover:text-gold'}`}
                      >
                        📱 {t('loginMethodPhone')}
                      </button>
                      */}
                      <button
                        type="button"
                        onClick={() => { setDevoteeMethod('email-otp'); resetFormStates(); }}
                        className={`flex-1 py-2 rounded-lg transition-all ${devoteeMethod === 'email-otp' ? 'bg-maroon text-gold shadow-sm' : 'text-gold-pale/60 hover:text-gold'}`}
                      >
                        ✉️ {t('loginMethodEmail')} (OTP)
                      </button>
                      <button
                        type="button"
                        onClick={() => { setDevoteeMethod('email-password'); resetFormStates(); }}
                        className={`flex-1 py-2 rounded-lg transition-all ${devoteeMethod === 'email-password' ? 'bg-maroon text-gold shadow-sm' : 'text-gold-pale/60 hover:text-gold'}`}
                      >
                        🔑 Email & Password
                      </button>
                    </div>

                    {/* EMAIL OTP FORM */}
                    {devoteeMethod === 'email-otp' ? (
                      <form onSubmit={handleEmailOtpSubmit} className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div>
                            <label className="block text-xs font-medium text-gold-pale mb-1">
                              {t('emailAddrLabel')}:
                            </label>
                            <div className="relative flex items-center">
                              <Mail className="absolute left-3 w-4 h-4 text-gold" />
                              <input
                                type="email"
                                required
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                className="w-full pl-9 pr-28 py-2.5 border border-gold/25 rounded-xl bg-white/5 text-gold-pale text-sm focus:outline-none focus:border-gold placeholder-gold-pale/40"
                                placeholder={t('emailPlaceholderInput')}
                              />
                              <button
                                type="button"
                                onClick={handleSendEmailOtp}
                                disabled={emailOtpSending || isLoading || resendTimer > 0}
                                className="absolute right-1.5 px-3 py-1.5 bg-maroon hover:bg-maroon-md text-gold text-xs font-bold rounded-lg transition-colors disabled:opacity-50"
                              >
                                {emailOtpSending 
                                  ? t('verifyingBtn') 
                                  : (resendTimer > 0 
                                      ? `${t('resendCodeBtn')} (${resendTimer}s)` 
                                      : (emailOtpSent ? t('resendCodeBtn') : t('getCodeBtn')))}
                              </button>
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-gold-pale mb-1">
                              {t('enterEmailCodeLabel')}:
                            </label>
                            <div className="relative">
                              <Lock className="absolute left-3 top-3 w-4 h-4 text-gold" />
                              <input
                                type="text"
                                required
                                value={emailOtpCode}
                                onChange={(e) => setEmailOtpCode(e.target.value)}
                                className="w-full pl-9 pr-3 py-2.5 border border-gold/25 rounded-xl bg-white/5 text-gold-pale text-sm text-center tracking-[0.4em] font-bold focus:outline-none focus:border-gold placeholder-gold-pale/40"
                                placeholder="------"
                                maxLength={6}
                              />
                            </div>
                            <p className={`text-[11px] mt-1 font-semibold ${emailOtpSent ? 'text-emerald-400' : 'text-amber-400'}`}>
                              {emailOtpSent ? t('emailCodeSentText') : t('emailCodePendingText')}
                            </p>
                          </div>
                        </div>

                        {simulatedCode && (
                          <div className="bg-amber-950/60 border border-amber-500/50 p-2 rounded-lg text-xs text-amber-300 text-center font-mono font-bold">
                            🔑 Demo Email OTP Code: {simulatedCode}
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={isLoading}
                          className="w-full py-3 px-4 bg-gradient-to-r from-maroon to-[#6b0f24] hover:from-[#5c0b1e] hover:to-maroon text-gold font-bold font-cinzel text-xs uppercase tracking-wider rounded-xl border border-gold/30 shadow-md transition-all active:scale-[0.98]"
                        >
                          {isLoading ? t('verifyingBtn') : t('signInBtn')}
                        </button>
                      </form>
                    ) : (
                      /* DEVOTEE EMAIL & PASSWORD FORM */
                      <form onSubmit={handlePartnerLoginSubmit} className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div>
                            <label className="block text-xs font-medium text-gold-pale mb-1">
                              {t('emailAddrLabel')}:
                            </label>
                            <div className="relative">
                              <Mail className="absolute left-3 top-3 w-4 h-4 text-gold" />
                              <input
                                type="email"
                                required
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                className="w-full pl-9 pr-3 py-2.5 border border-gold/25 rounded-xl bg-white/5 text-gold-pale text-sm focus:outline-none focus:border-gold placeholder-gold-pale/40"
                                placeholder={t('emailPlaceholderInput')}
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-gold-pale mb-1">
                              {t('passwordLabel')}:
                            </label>
                            <div className="relative">
                              <Lock className="absolute left-3 top-3 w-4 h-4 text-gold" />
                              <input
                                type="password"
                                required
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full pl-9 pr-3 py-2.5 border border-gold/25 rounded-xl bg-white/5 text-gold-pale text-sm focus:outline-none focus:border-gold placeholder-gold-pale/40"
                                placeholder={t('passwordPlaceholder')}
                              />
                            </div>
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={isLoading}
                          className="w-full py-3 px-4 bg-gradient-to-r from-maroon to-[#6b0f24] hover:from-[#5c0b1e] hover:to-maroon text-gold font-bold font-cinzel text-xs uppercase tracking-wider rounded-xl border border-gold/30 shadow-md transition-all active:scale-[0.98]"
                        >
                          {isLoading ? t('signingInBtn') : t('signInDashboardBtn')}
                        </button>
                      </form>
                    )}

                    {/* OR DIVIDER & GOOGLE LOGIN */}
                    <div className="relative flex py-1 items-center">
                      <div className="flex-grow border-t border-gold/15"></div>
                      <span className="flex-shrink mx-3 text-gold-pale/50 text-[11px] font-sans">OR</span>
                      <div className="flex-grow border-t border-gold/15"></div>
                    </div>

                    {GOOGLE_CLIENT_ID ? (
                      <div ref={googleBtnRef} className="w-full flex justify-center [&>div]:!w-full" />
                    ) : (
                      <div
                        title="Google Sign-In needs a Client ID configured in frontend/.env.local (VITE_GOOGLE_CLIENT_ID)"
                        className="w-full py-2.5 px-4 border border-gold/10 rounded-xl bg-white/5 text-xs font-bold text-gold-pale/40 flex items-center justify-center gap-2 cursor-not-allowed select-none"
                      >
                        <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="Google" className="w-4 h-4 shrink-0 bg-white/50 rounded-full p-0.5 opacity-50" />
                        <span>Google Sign-In not configured yet</span>
                      </div>
                    )}

                  </div>
                )}

                {/* PARTNER LOGIN FORM (EMAIL & PASSWORD SIDE-BY-SIDE) */}
                {loginRole !== 'devotee' && (
                  <form onSubmit={handlePartnerLoginSubmit} className="space-y-4 font-sans">
                    {totpRequired ? (
                      <div className="space-y-3">
                        <p className="text-xs text-gold-pale font-medium">
                          Enter 6-digit Authenticator code:
                        </p>
                        <input
                          type="text"
                          required
                          value={totpToken}
                          onChange={(e) => setTotpToken(e.target.value)}
                          className="w-full py-2.5 border border-gold/30 rounded-xl bg-white/5 text-gold-pale text-center text-sm tracking-[0.4em] font-bold focus:outline-none focus:border-gold"
                          placeholder="------"
                          maxLength={6}
                        />
                        <button
                          type="submit"
                          disabled={isLoading}
                          className="w-full py-3 bg-maroon text-gold font-bold font-cinzel text-xs uppercase rounded-xl border border-gold/30"
                        >
                          {t('verifyingBtn')}
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div>
                            <label className="block text-xs font-medium text-gold-pale mb-1">
                              {t('emailAddrLabel')}:
                            </label>
                            <div className="relative">
                              <Mail className="absolute left-3 top-3 w-4 h-4 text-gold" />
                              <input
                                type="email"
                                required
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                className="w-full pl-9 pr-3 py-2.5 border border-gold/25 rounded-xl bg-white/5 text-gold-pale text-sm focus:outline-none focus:border-gold placeholder-gold-pale/40"
                                placeholder={t('emailPlaceholderInput')}
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-gold-pale mb-1">
                              {t('passwordLabel')}:
                            </label>
                            <div className="relative">
                              <Lock className="absolute left-3 top-3 w-4 h-4 text-gold" />
                              <input
                                type="password"
                                required
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full pl-9 pr-3 py-2.5 border border-gold/25 rounded-xl bg-white/5 text-gold-pale text-sm focus:outline-none focus:border-gold placeholder-gold-pale/40"
                                placeholder={t('passwordPlaceholder')}
                              />
                            </div>
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={isLoading}
                          className="w-full py-3 bg-gradient-to-r from-maroon to-[#6b0f24] hover:from-[#5c0b1e] hover:to-maroon text-gold font-bold font-cinzel text-xs uppercase tracking-wider rounded-xl border border-gold/30 shadow-md transition-all active:scale-[0.98]"
                        >
                          {isLoading ? t('signingInBtn') : t('signInDashboardBtn')}
                        </button>
                      </>
                    )}
                  </form>
                )}
              </>
            )}

            {/* =========================================================================
                VIEW 2: REGISTER MODE (REGISTER FORM WITH SIDE-BY-SIDE FIELDS)
               ========================================================================= */}
            {authMode === 'register' && (
              <form onSubmit={handleRegisterSubmit} className="space-y-4 font-sans">
                
                {/* Row 1: Full Name & Email Address */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-gold-pale mb-1">
                      {t('fullName')} *:
                    </label>
                    <div className="relative">
                      <User className="absolute left-3 top-3 w-4 h-4 text-gold" />
                      <input
                        type="text"
                        required
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        className="w-full pl-9 pr-3 py-2.5 border border-gold/25 rounded-xl bg-white/5 text-gold-pale text-sm focus:outline-none focus:border-gold placeholder-gold-pale/40"
                        placeholder="Enter your full name"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gold-pale mb-1">
                      {t('emailAddr')} *:
                    </label>
                    <div className="relative flex items-center">
                      <Mail className="absolute left-3 w-4 h-4 text-gold" />
                      <input
                        type="email"
                        required
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        className="w-full pl-9 pr-28 py-2.5 border border-gold/25 rounded-xl bg-white/5 text-gold-pale text-sm focus:outline-none focus:border-gold placeholder-gold-pale/40"
                        placeholder="name@example.com"
                      />
                      <button
                        type="button"
                        onClick={handleSendRegEmailOtp}
                        disabled={regEmailOtpSending || isLoading || resendTimer > 0}
                        className="absolute right-1.5 px-3 py-1.5 bg-maroon hover:bg-maroon-md text-gold text-xs font-bold rounded-lg transition-colors disabled:opacity-50"
                      >
                        {regEmailOtpSending 
                          ? t('verifyingBtn') 
                          : (resendTimer > 0 
                              ? `${t('resendCodeBtn')} (${resendTimer}s)` 
                              : (regEmailOtpSent ? t('resendCodeBtn') : t('getCodeBtn')))}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Row 2: 6-Digit Email Verification Code & Secret Password */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-medium text-gold-pale mb-1">
                      6-Digit Email OTP Code *:
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3 w-4 h-4 text-gold" />
                      <input
                        type="text"
                        required
                        value={regEmailOtpCode}
                        onChange={(e) => setRegEmailOtpCode(e.target.value)}
                        className="w-full pl-9 pr-3 py-2.5 border border-gold/25 rounded-xl bg-white/5 text-gold-pale text-sm text-center tracking-[0.4em] font-bold focus:outline-none focus:border-gold placeholder-gold-pale/40"
                        placeholder="------"
                        maxLength={6}
                      />
                    </div>
                    <p className={`text-[11px] mt-1 font-semibold ${regEmailOtpSent ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {regEmailOtpSent ? t('emailCodeSentText') : 'Click "Get Code" above to receive Email OTP'}
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gold-pale mb-1">
                      {t('secretPass')} *:
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3 w-4 h-4 text-gold" />
                      <input
                        type="password"
                        required
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        className="w-full pl-9 pr-3 py-2.5 border border-gold/25 rounded-xl bg-white/5 text-gold-pale text-sm focus:outline-none focus:border-gold placeholder-gold-pale/40"
                        placeholder="Create a password"
                      />
                    </div>
                  </div>
                </div>

                {/* Row 3: Role Specific Extension Fields */}
                {loginRole !== 'devotee' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-gold/15">
                    <div>
                      <label className="block text-xs font-medium text-gold-pale mb-1">
                        {t('locationLabel')}:
                      </label>
                      <div className="relative">
                        <MapPin className="absolute left-3 top-3 w-4 h-4 text-gold" />
                        <input
                          type="text"
                          value={regLocation}
                          onChange={(e) => setRegLocation(e.target.value)}
                          className="w-full pl-9 pr-3 py-2.5 border border-gold/25 rounded-xl bg-white/5 text-gold-pale text-sm focus:outline-none focus:border-gold"
                          placeholder="e.g. Hyderabad, Bengaluru"
                        />
                      </div>
                    </div>

                    {loginRole === 'purohit' && (
                      <div>
                        <label className="block text-xs font-medium text-gold-pale mb-1">
                          {t('specializationLabel')}:
                        </label>
                        <input
                          type="text"
                          value={regSpecialization}
                          onChange={(e) => setRegSpecialization(e.target.value)}
                          className="w-full px-3 py-2.5 border border-gold/25 rounded-xl bg-white/5 text-gold-pale text-sm focus:outline-none focus:border-gold"
                          placeholder="e.g. Satyanarayana Vratam"
                        />
                      </div>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-3 px-4 bg-gradient-to-r from-gold via-amber-500 to-gold hover:from-amber-400 hover:to-gold text-maroon font-bold font-cinzel text-xs uppercase tracking-wider rounded-xl border border-gold shadow-md transition-all active:scale-[0.98]"
                >
                  {isLoading ? 'Creating Account...' : `${t('registerBtn')} ✦`}
                </button>

              </form>
            )}

          </div>

          {/* FOOTER LINKS WITH IN-PAGE TOGGLE */}
          <div className="mt-6 pt-4 border-t border-gold/15 text-center text-xs space-y-2 font-sans">
            {authMode === 'login' ? (
              <div>
                <Link 
                  to="/reset-password" 
                  className="text-gold-pale/80 hover:text-gold font-semibold transition-colors"
                >
                  {t('forgotPasswordText')}
                </Link>
              </div>
            ) : (
              <div>
                <span className="text-gold-pale/60">Already have an account? </span>
                <button 
                  type="button"
                  onClick={() => { setAuthMode('login'); resetFormStates(); }}
                  className="text-gold font-bold hover:underline bg-transparent border-none p-0 cursor-pointer"
                >
                  {t('signIn')}
                </button>
              </div>
            )}
          </div>

        </div>

      </div>
    </div>
  );
};



