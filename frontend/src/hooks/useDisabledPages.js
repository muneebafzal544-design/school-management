import { useQuery } from '@tanstack/react-query';
import { getMyFeatures } from '../api/platform';
import { useAuth } from '../context/AuthContext';

const NONE = [];

/** Pages the super admin has switched off for the signed-in user's school. */
export function useDisabledPages() {
  const { user } = useAuth();
  const { data } = useQuery({
    queryKey: ['features', user?.schema],
    queryFn:  () => getMyFeatures().then(r => r.data?.pages ?? []),
    enabled:  !!user?.schema,
    staleTime: 60_000,
  });
  return data ?? NONE;
}

export const isUnder = (path, pages) => pages.some(p => path === p || path.startsWith(`${p}/`));
