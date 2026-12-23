import { useState } from 'react';
import { PortalProvider, usePortal } from './context/PortalContext';
import { LandingPage } from './components/LandingPage';
import { AuthView } from './components/AuthView';
import { ApplicantPortal } from './components/ApplicantPortal';
import { OfficialsPortal } from './components/OfficialsPortal';
import { SuperAdminPortal } from './components/SuperAdminPortal';

function PortalRouter() {
  const { currentUser, authLoading } = usePortal();
  const [view, setView] = useState<'landing' | 'auth' | 'portal'>('landing');
  const [authTab, setAuthTab] = useState<'applicant' | 'official' | 'admin'>('applicant');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-600">
        Loading Ballari Municipal Portal...
      </div>
    );
  }

  if (view === 'portal' && currentUser) {
    if (currentUser.role === 'applicant') {
      return <ApplicantPortal onBackToLanding={() => setView('landing')} />;
    }
    if (currentUser.role === 'officer' || currentUser.role === 'department_head') {
      return <OfficialsPortal onBackToLanding={() => setView('landing')} />;
    }
    if (currentUser.role === 'super_admin') {
      return <SuperAdminPortal onBackToLanding={() => setView('landing')} />;
    }
  }

  if (view === 'auth') {
    return (
      <AuthView
        initialTab={authTab}
        initialMode={authMode}
        onBackToLanding={() => setView('landing')}
        onAuthenticated={() => setView('portal')}
      />
    );
  }

  return (
    <LandingPage
      onOpenAuth={(tab = 'applicant', mode = 'login') => {
        setAuthTab(tab);
        setAuthMode(mode);
        setView('auth');
      }}
      onEnterPortal={() => {
        if (currentUser) {
          setView('portal');
        } else {
          setView('auth');
        }
      }}
    />
  );
}

export default function App() {
  return (
    <PortalProvider>
      <PortalRouter />
    </PortalProvider>
  );
}
