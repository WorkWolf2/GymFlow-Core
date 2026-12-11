import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRealtime } from '@core/ws/useRealtime';
import { membersApi, type ListMembersParams } from './api';
import type { MemberRequest } from './types';

export function useMembers(params: ListMembersParams) {
  const qc = useQueryClient();

  useRealtime('/topic/realtime', (ev) => {
    const entity = ev.entity?.toUpperCase();
    if (!entity || ['USER', 'SUBSCRIPTION', 'MEDICAL_CERTIFICATE'].includes(entity)) {
      void qc.invalidateQueries({ queryKey: ['members'] });
    }
  });

  return useQuery({
    queryKey: ['members', params],
    queryFn: () => membersApi.list(params),
  });
}

export function useMember(id: string | undefined) {
  return useQuery({
    queryKey: ['members', 'detail', id],
    queryFn: () => membersApi.getById(id!),
    enabled: Boolean(id),
  });
}

export function useMemberDossier(userId: string | undefined) {
  return useQuery({
    queryKey: ['members', 'dossier', userId],
    queryFn: () => membersApi.getDossier(userId!),
    enabled: Boolean(userId),
  });
}

export function useMemberMutations() {
  const qc = useQueryClient();

  const invalidate = (id?: string) => {
    void qc.invalidateQueries({ queryKey: ['members'] });
    if (id) {
      void qc.invalidateQueries({ queryKey: ['members', 'detail', id] });
      void qc.invalidateQueries({ queryKey: ['members', 'dossier', id] });
    }
  };

  const createMember = useMutation({
    mutationFn: (payload: MemberRequest) => membersApi.create(payload),
    onSuccess: () => invalidate(),
  });

  const updateMember = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: MemberRequest }) =>
      membersApi.update(id, payload),
    onSuccess: (_, vars) => invalidate(vars.id),
  });

  const deleteMember = useMutation({
    mutationFn: (id: string) => membersApi.remove(id),
    onSuccess: () => invalidate(),
  });

  return { createMember, updateMember, deleteMember, invalidate };
}
