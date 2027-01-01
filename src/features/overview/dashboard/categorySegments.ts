import type { Minor } from '@/domain/money';
import { useTheme } from '@/theme';
import type { Analytics } from '../useAnalytics';

/** Categories shown one by one in the ring and its list; the rest are summed as «Другое». */
const MAX_SEGMENTS = 7;

export interface HeroSegment {
  id: string;
  name: string;
  color: string;
  value: Minor;
}

/** Categories of one kind for the ring: the biggest ones, the rest as one grey «Другое». */
export function useHeroSegments(a: Analytics, kind: 'expense' | 'income' = 'expense'): HeroSegment[] {
  const theme = useTheme();
  const tree = kind === 'income' ? a.incomeTree : a.tree;
  const top = tree.slice(0, MAX_SEGMENTS);
  const rest = tree.slice(MAX_SEGMENTS).reduce((s, n) => s + n.value, 0);
  const out: HeroSegment[] = top.map((n) => {
    const c = a.categoryById.get(n.id);
    return { id: n.id || 'none', name: c?.name ?? 'Без категории', color: theme.cat(c?.color ?? theme.colors.transfer), value: n.value };
  });
  if (rest > 0) out.push({ id: 'other', name: 'Другое', color: theme.colors.transfer, value: rest });
  return out;
}
