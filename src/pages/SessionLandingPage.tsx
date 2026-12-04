import React from 'react';
import { ActiveSession } from '../lib/auth';
import { AdminPortalPage } from './AdminPortalPage';
import { ApplicantPortalPage } from './ApplicantPortalPage';
import { FieldOfficerPortalPage } from './FieldOfficerPortalPage';

interface SessionLandingPageProps {
  session: ActiveSession;
  onNavigate: (path: string) => void;
  onLogout: () => void;
  onSessionUpdated?: (session: ActiveSession) => void;
}

export const SessionLandingPage: React.FC<SessionLandingPageProps> = ({
  session,
  onNavigate,
  onLogout,
  onSessionUpdated
}) => {
  if (session.portal === 'internal') {
    return (
      <AdminPortalPage
        session={session}
        onNavigateHome={() => onNavigate('/')}
        onLogout={onLogout}
      />
    );
  }

  if (session.portal === 'petugas') {
    return (
      <FieldOfficerPortalPage
        session={session}
        onNavigateHome={() => onNavigate('/')}
        onLogout={onLogout}
      />
    );
  }

  return (
    <ApplicantPortalPage
      session={session}
      onNavigateHome={() => onNavigate('/')}
      onLogout={onLogout}
      onSessionUpdated={(next) => onSessionUpdated?.(next)}
    />
  );
};
