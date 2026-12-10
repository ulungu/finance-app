import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';

import { IconBadge, lineIcon, ThemedText } from '@/components';
import { EMPTY_FILTER } from '@/domain/feed';
import { formatMoney } from '@/domain/money';
import { humanDate, periodContaining, shiftPeriod } from '@/domain/period';
import { looksLikeEntry } from '@/domain/quickEntry';
import { QuickChips } from '@/features/quick/QuickEntryBar';
import { useQuickEntry } from '@/features/quick/useQuickEntry';
import { useDbQuery } from '@/hooks';
import { t } from '@/i18n';
import { accountsRepository } from '@/repositories/accounts';
import { categoriesRepository } from '@/repositories/categories';
import { debtsRepository } from '@/repositories/debts';
import { transactionsRepository } from '@/repositories/transactions';
import { exportOperations } from '@/services/export/exportOperations';
import { openEntry } from '@/state/entryModal';
import { getFeedFilter, setFeedFilter } from '@/state/feedFilter';
import { useFilters } from '@/state/FiltersProvider';
import { closePalette, openPalette, usePaletteOpen } from '@/state/palette';
import { showToast } from '@/state/toast';
import { useThemeToggle } from '@/state/useThemeToggle';
import { fontFamilyFor, useTheme } from '@/theme';

const p = t.palette;

interface Item {
  key: string;
  group: string;
  title: string;
  subtitle?: string;
  right?: string;
  icon: string;
  color: string;
  run: () => void;
}

const MAX_PER_GROUP = 6;

function includes(hay: string | null | undefined, q: string): boolean {
  return !!hay && hay.toLowerCase().includes(q);
}

function PaletteBody() {
  const theme = useTheme();
  const { period, setPeriod, accountId, setAccountId } = useFilters();
  const themeToggle = useThemeToggle();
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const entryMode = looksLikeEntry(text);
  const entry = useQuickEntry(entryMode ? text : '');

  const { data: txs } = useDbQuery(() => transactionsRepository.list({}));
  const { data: accounts } = useDbQuery(() => accountsRepository.listWithBalances());
  const { data: categories } = useDbQuery(() => categoriesRepository.listAll());
  const { data: debts } = useDbQuery(() => debtsRepository.list());

  const items = useMemo<Item[]>(() => {
    if (entryMode) return [];
    const q = text.trim().toLowerCase();
    const go = (fn: () => void) => () => {
      closePalette();
      fn();
    };
    const commands: Item[] = [
      {
        key: 'cmd-prev',
        group: p.commands,
        title: p.prevMonth,
        icon: 'calendar-arrow-left',
        color: theme.colors.primary,
        run: go(() => {
          setPeriod(period.kind === 'month' ? shiftPeriod(period, -1) : shiftPeriod(periodContaining('month'), -1));
          router.navigate('/transactions');
        }),
      },
      {
        key: 'cmd-export',
        group: p.commands,
        title: p.exportPeriod,
        icon: 'microsoft-excel',
        color: theme.colors.income,
        run: go(() => void exportOperations(period, accountId, getFeedFilter()).then((m) => m && showToast(m))),
      },
      { key: 'cmd-theme', group: p.commands, title: p.toggleTheme, icon: 'theme-light-dark', color: theme.colors.debt, run: go(themeToggle.toggle) },
      { key: 'cmd-import', group: p.commands, title: p.openImport, icon: 'file-upload-outline', color: theme.colors.primary, run: go(() => router.navigate('/import')) },
      { key: 'cmd-cal', group: p.commands, title: p.openCalendar, icon: 'calendar-month-outline', color: theme.colors.primary, run: go(() => router.navigate('/calendar')) },
    ].filter((c) => !q || c.title.toLowerCase().includes(q));
    if (!q) return commands;

    const catById = new Map((categories ?? []).map((c) => [c.id, c]));
    const accById = new Map((accounts ?? []).map((a) => [a.id, a]));
    const ops: Item[] = (txs ?? [])
      .filter((x) => includes(x.note, q) || includes(x.categoryId ? catById.get(x.categoryId)?.name : null, q) || includes(x.subcategoryId ? catById.get(x.subcategoryId)?.name : null, q))
      .slice(0, MAX_PER_GROUP)
      .map((x) => {
        const c = x.categoryId ? catById.get(x.categoryId) : undefined;
        return {
          key: `op-${x.id}`,
          group: p.operations,
          title: c?.name ?? (x.type === 'transfer' ? t.feed.transfer : t.feed.deletedCategory),
          subtitle: [humanDate(x.date), x.note, accById.get(x.accountId)?.name].filter(Boolean).join(' · '),
          right: (x.type === 'expense' ? '−' : x.type === 'income' ? '+' : '') + formatMoney(x.amount, x.currency),
          icon: c?.icon ?? 'swap-horizontal',
          color: c?.color ?? theme.colors.transfer,
          run: go(() => openEntry({ id: x.id })),
        };
      });
    const accs: Item[] = (accounts ?? [])
      .filter((a) => !a.archived && includes(a.name, q))
      .slice(0, MAX_PER_GROUP)
      .map((a) => ({
        key: `acc-${a.id}`,
        group: p.accounts,
        title: a.name,
        right: formatMoney(a.balance, a.currency),
        icon: a.icon,
        color: a.color,
        run: go(() => {
          setAccountId(a.id);
          router.navigate('/transactions');
        }),
      }));
    const cats: Item[] = (categories ?? [])
      .filter((c) => !c.parentId && !c.archived && includes(c.name, q))
      .slice(0, MAX_PER_GROUP)
      .map((c) => ({
        key: `cat-${c.id}`,
        group: p.categories,
        title: c.name,
        subtitle: c.kind === 'income' ? t.transaction.types.income : t.transaction.types.expense,
        icon: c.icon,
        color: c.color,
        run: go(() => {
          setFeedFilter({ ...EMPTY_FILTER, categoryIds: [c.id] });
          router.navigate('/transactions');
        }),
      }));
    const dbs: Item[] = (debts ?? [])
      .filter((d) => includes(d.person, q) || includes(d.comment, q))
      .slice(0, MAX_PER_GROUP)
      .map((d) => ({
        key: `debt-${d.id}`,
        group: p.debts,
        title: d.person,
        subtitle: d.comment ?? undefined,
        right: formatMoney(d.amount, d.currency),
        icon: 'handshake-outline',
        color: theme.colors.debt,
        run: go(() => router.push({ pathname: '/debt/[id]', params: { id: d.id } })),
      }));
    return [...ops, ...accs, ...cats, ...dbs, ...commands];
  }, [entryMode, text, txs, accounts, categories, debts, theme, period, accountId, setPeriod, setAccountId, themeToggle.toggle]);

  const index = Math.min(active, Math.max(0, items.length - 1));
  const ref = useRef({ items, index, entryMode, entry });
  useEffect(() => {
    ref.current = { items, index, entryMode, entry };
  });

  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      const cur = ref.current;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        closePalette();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopImmediatePropagation();
        const n = cur.items.length;
        if (n) setActive((cur.index + (e.key === 'ArrowDown' ? 1 : n - 1)) % n);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (cur.entryMode) {
          if (cur.entry.ready) void cur.entry.save().then((ok) => ok && closePalette());
        } else cur.items[cur.index]?.run();
      }
    };
    window.addEventListener('keydown', listener, true);
    return () => window.removeEventListener('keydown', listener, true);
  }, []);

  let lastGroup = '';
  return (
    <View
      style={{
        width: '100%',
        maxWidth: 620,
        maxHeight: '80%',
        borderRadius: 22,
        backgroundColor: theme.colors.surface,
        borderWidth: 1,
        borderColor: theme.colors.border,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOpacity: 0.3,
        shadowRadius: 30,
        shadowOffset: { width: 0, height: 14 },
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, borderBottomWidth: 1, borderBottomColor: theme.colors.border }}>
        <MaterialCommunityIcons name={entryMode ? 'lightning-bolt-outline' : 'magnify'} size={22} color={theme.colors.primary} />
        <TextInput
          value={text}
          onChangeText={(v) => {
            setText(v);
            setActive(0);
          }}
          autoFocus
          placeholder={p.placeholder}
          placeholderTextColor={theme.colors.textMuted}
          accessibilityLabel={p.open}
          style={{ flex: 1, height: 58, fontSize: 17, color: theme.colors.text, fontFamily: fontFamilyFor('500'), outlineStyle: 'none' } as object}
        />
        <ThemedText variant="caption" style={{ fontSize: 12 }}>Esc</ThemedText>
      </View>
      <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ padding: 8 }} keyboardShouldPersistTaps="handled">
        {entryMode ? (
          <View style={{ padding: 10, gap: 10 }}>
            <ThemedText variant="caption">{p.newEntry}</ThemedText>
            {entry.parse ? <QuickChips parse={entry.parse} entry={entry} /> : null}
            <ThemedText variant="caption" style={{ color: entry.ready ? theme.colors.primary : theme.colors.textMuted }}>
              {entry.ready ? t.quick.enterToSave : t.quick.fillMissing}
            </ThemedText>
          </View>
        ) : items.length === 0 ? (
          <ThemedText variant="caption" style={{ padding: 12 }}>{p.empty}</ThemedText>
        ) : (
          items.map((it, i) => {
            const header = it.group !== lastGroup ? it.group : null;
            lastGroup = it.group;
            return (
              <View key={it.key}>
                {header ? <ThemedText variant="caption" style={{ fontSize: 12, paddingHorizontal: 10, paddingTop: i ? 10 : 4, paddingBottom: 4 }}>{header}</ThemedText> : null}
                <Pressable
                  onPress={it.run}
                  onHoverIn={() => setActive(i)}
                  accessibilityRole="button"
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 12, backgroundColor: i === index ? theme.colors.primarySoft : 'transparent' }}
                >
                  {it.group === p.commands ? (
                    <View style={{ width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.background }}>
                      <MaterialCommunityIcons name={lineIcon(it.icon)} size={18} color={it.color} />
                    </View>
                  ) : (
                    <IconBadge icon={it.icon} color={it.color} size={32} />
                  )}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <ThemedText numberOfLines={1} style={{ fontSize: 15, fontWeight: '500' }}>{it.title}</ThemedText>
                    {it.subtitle ? <ThemedText numberOfLines={1} variant="caption" style={{ fontSize: 12 }}>{it.subtitle}</ThemedText> : null}
                  </View>
                  {it.right ? <ThemedText style={{ fontSize: 14, color: theme.colors.textMuted }}>{it.right}</ThemedText> : null}
                </Pressable>
              </View>
            );
          })
        )}
      </ScrollView>
      <View style={{ paddingHorizontal: 18, paddingVertical: 9, borderTopWidth: 1, borderTopColor: theme.colors.border }}>
        <ThemedText variant="caption" style={{ fontSize: 12 }}>{p.footer}</ThemedText>
      </View>
    </View>
  );
}

/** Ctrl+K anywhere on the wide web window opens the palette. Mounted once in the tabs layout. */
export function CommandPalette() {
  const theme = useTheme();
  const open = usePaletteOpen();
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const listener = (e: KeyboardEvent) => {
      // e.code works with the Russian layout too (Ctrl+Л).
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.code === 'KeyK' || e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        openPalette();
      }
    };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);
  if (!open) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={closePalette}>
      <View style={{ flex: 1, alignItems: 'center', paddingTop: '12%', paddingHorizontal: 16 }}>
        <Pressable accessibilityLabel={t.desk.close} onPress={closePalette} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: theme.colors.scrim }} />
        <PaletteBody />
      </View>
    </Modal>
  );
}
