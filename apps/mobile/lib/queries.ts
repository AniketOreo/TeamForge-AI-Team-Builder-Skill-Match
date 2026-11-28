import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';

export const qk = {
  profile: ['profile'] as const,
  team: ['team'] as const,
};

export const useProfile = () => useQuery({ queryKey: qk.profile, queryFn: () => api.getMyProfile() });

export const useTeam = () => useQuery({ queryKey: qk.team, queryFn: () => api.getMyTeam() });

export function useRefreshJoinCode() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (teamId: string) => api.refreshJoinCode(teamId),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.team }),
  });
}

export function useJoinTeam() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => api.joinTeam(code),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: qk.team });
      qc.invalidateQueries({ queryKey: qk.profile });
    },
  });
}
