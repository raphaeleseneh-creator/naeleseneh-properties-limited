import { useConvexAuth, useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';

export function useAccountLabel() {
  const { isAuthenticated } = useConvexAuth();
  const profile = useQuery(api.roles.me, isAuthenticated ? {} : 'skip');
  const name = isAuthenticated ? profile?.name?.trim() || profile?.agencyName?.trim() : undefined;

  return {
    isAuthenticated,
    accountLabel: name || 'My account',
    accountTitle: name ? `${name} — My account` : 'My account',
  };
}
