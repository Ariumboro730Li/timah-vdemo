import React, { useEffect, useState } from 'react';
import { ActiveSession, clearActiveSession, getActiveSession } from './lib/auth';
import { WelcomePage } from './pages/WelcomePage';
import { ApplicantLoginPage } from './pages/ApplicantLoginPage';
import { ApplicantRegisterPage } from './pages/ApplicantRegisterPage';
import { InternalLoginPage } from './pages/InternalLoginPage';
import { FieldOfficerLoginPage } from './pages/FieldOfficerLoginPage';
import { SessionLandingPage } from './pages/SessionLandingPage';

function normalizePath(pathname: string): string {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/petugas' || clean === '/pwa') {
    return '/petugas/login';
  }
  if (
    clean === '/' ||
    clean === '/login' ||
    clean === '/register' ||
    clean === '/internal/login' ||
    clean === '/petugas/login' ||
    clean === '/sesi'
  ) {
    return clean;
  }
  return '/';
}

export default function App() {
  const [path, setPath] = useState<string>(() => normalizePath(window.location.pathname));
  const [session, setSession] = useState<ActiveSession | null>(() => getActiveSession());

  useEffect(() => {
    const onPopState = () => setPath(normalizePath(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (nextPath: string) => {
    const target = normalizePath(nextPath);
    if (window.location.pathname !== target) {
      window.history.pushState({}, '', target);
    }
    setPath(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAuthenticated = (nextSession: ActiveSession) => {
    setSession(nextSession);
    navigate('/sesi');
  };

  const handleLogout = () => {
    const prevPortal = session?.portal;
    clearActiveSession();
    setSession(null);
    if (prevPortal === 'internal') {
      navigate('/internal/login');
    } else if (prevPortal === 'petugas') {
      navigate('/petugas/login');
    } else {
      navigate('/login');
    }
  };

  if (path === '/sesi' && session) {
    return (
      <SessionLandingPage
        session={session}
        onNavigate={navigate}
        onLogout={handleLogout}
        onSessionUpdated={setSession}
      />
    );
  }

  if (path === '/login') {
    if (session?.portal === 'pemohon') {
      return (
        <SessionLandingPage
          session={session}
          onNavigate={navigate}
          onLogout={handleLogout}
          onSessionUpdated={setSession}
        />
      );
    }
    return <ApplicantLoginPage onNavigate={navigate} onAuthenticated={handleAuthenticated} />;
  }

  if (path === '/register') {
    if (session?.portal === 'pemohon') {
      return (
        <SessionLandingPage
          session={session}
          onNavigate={navigate}
          onLogout={handleLogout}
          onSessionUpdated={setSession}
        />
      );
    }
    return <ApplicantRegisterPage onNavigate={navigate} onAuthenticated={handleAuthenticated} />;
  }

  if (path === '/internal/login') {
    if (session?.portal === 'internal') {
      return (
        <SessionLandingPage
          session={session}
          onNavigate={navigate}
          onLogout={handleLogout}
          onSessionUpdated={setSession}
        />
      );
    }
    return <InternalLoginPage onNavigate={navigate} onAuthenticated={handleAuthenticated} />;
  }

  if (path === '/petugas/login') {
    if (session?.portal === 'petugas') {
      return (
        <SessionLandingPage
          session={session}
          onNavigate={navigate}
          onLogout={handleLogout}
          onSessionUpdated={setSession}
        />
      );
    }
    return <FieldOfficerLoginPage onNavigate={navigate} onAuthenticated={handleAuthenticated} />;
  }

  return <WelcomePage session={session} onNavigate={navigate} />;
}
