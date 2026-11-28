import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';
import { useAuth } from './auth';

export const qk = {
  profile: (userId: string | null) => ['profile', userId] as const,
  team: (userId: string | null) => ['team', userId] as const,
};

export function useProfile() {
  const { session } = useAuth();
  return useQuery({ queryKey: qk.profile(session?.userId ?? null), queryFn: () => api.getMyProfile(), enabled: !!session });
}

export function useTeam() {
  const { session } = useAuth();
  return useQuery({ queryKey: qk.team(session?.userId ?? null), queryFn: () => api.getMyTeam(), enabled: !!session });
}

export function useRefreshJoinCode() {
  const qc = useQueryClient();
  const { session } = useAuth();
  return useMutation({
    mutationFn: (teamId: string) => api.refreshJoinCode(teamId),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.team(session?.userId ?? null) }),
  });
}

export function useJoinTeam() {
  const qc = useQueryClient();
  const { session } = useAuth();
  return useMutation({
    mutationFn: (code: string) => api.joinTeam(code),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.team(session?.userId ?? null) });
      qc.invalidateQueries({ queryKey: qk.profile(session?.userId ?? null) });
    },
  });
}
