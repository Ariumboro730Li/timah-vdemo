import defaultUser from '../snapshots/user.json';
import defaultPlanning from '../snapshots/planning.json';
import defaultImplementation from '../snapshots/implementation.json';
import defaultPumk from '../snapshots/pumk.json';
import defaultMonev from '../snapshots/monev.json';
import defaultGovernance from '../snapshots/governance.json';
import {
  AllAdminSnapshots,
  GovernanceSnapshot,
  ImplementationSnapshot,
  MonevSnapshot,
  PlanningSnapshot,
  PumkSnapshot,
  UserSnapshotPublic
} from '../types/admin';

async function fetchSnapshotOrFallback<T>(endpoint: string, fallback: T): Promise<T> {
  try {
    const res = await fetch(endpoint, { cache: 'no-store' });
    if (!res.ok) return fallback;
    return (await res.json()) as T;
  } catch {
    return fallback;
  }
}

function buildFallbackUserSnapshot(): UserSnapshotPublic {
  return {
    version: defaultUser.version,
    updatedAt: defaultUser.updatedAt,
    pemohon: defaultUser.pemohon.map(({ password: _pw, ...safe }) => safe),
    internalUsers: defaultUser.internalUsers.map(({ password: _pw, ...safe }) => safe),
    petugasLapangan: defaultUser.petugasLapangan.map(({ password: _pw, ...safe }) => safe)
  };
}

export async function loadAllAdminSnapshots(): Promise<AllAdminSnapshots> {
  const [user, planning, implementation, pumk, monev, governance] = await Promise.all([
    fetchSnapshotOrFallback<UserSnapshotPublic>('/api/snapshots/user', buildFallbackUserSnapshot()),
    fetchSnapshotOrFallback<PlanningSnapshot>(
      '/api/snapshots/planning',
      defaultPlanning as unknown as PlanningSnapshot
    ),
    fetchSnapshotOrFallback<ImplementationSnapshot>(
      '/api/snapshots/implementation',
      defaultImplementation as unknown as ImplementationSnapshot
    ),
    fetchSnapshotOrFallback<PumkSnapshot>('/api/snapshots/pumk', defaultPumk as unknown as PumkSnapshot),
    fetchSnapshotOrFallback<MonevSnapshot>('/api/snapshots/monev', defaultMonev as unknown as MonevSnapshot),
    fetchSnapshotOrFallback<GovernanceSnapshot>(
      '/api/snapshots/governance',
      defaultGovernance as unknown as GovernanceSnapshot
    )
  ]);

  return { user, planning, implementation, pumk, monev, governance };
}
