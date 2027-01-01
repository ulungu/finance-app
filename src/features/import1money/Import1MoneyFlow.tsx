import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { Button, Card, IconBadge, Screen, ThemedText } from '@/components';
import { EMPTY_FILTER } from '@/domain/feed';
import type { ImportData } from '@/domain/import1money';
import type { ExistingData, ImportOptions, ImportPlan } from '@/domain/import1moneyPlan';
import { formatNumber } from '@/domain/money';
import { periodContaining } from '@/domain/period';
import { useIsWide } from '@/hooks/useIsWide';
import { fmt, t } from '@/i18n';
import { Import1MoneyError, import1moneyService, pickFile, type PickedFile } from '@/services/import1money/importService';
import { setFeedFilter } from '@/state/feedFilter';
import { useFilters } from '@/state/FiltersProvider';
import { useTheme } from '@/theme';
import { Hero, ProgressBar } from './parts';
import { ResultView } from './ResultView';
import { monthsBetween } from './summary';
import { months } from './words';

const tt = t.import1m;

/** A loader that only flashes looks like a glitch. */
const MIN_LOADER_MS = 500;
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

type BadReason = 'not_1money' | 'damaged' | 'empty' | 'failed';

/** What the person has chosen on the summary; kept here so a failed save returns to the same place. */
export interface Draft {
  data: ImportData;
  existing: ExistingData;
  options: ImportOptions;
}

type Stage =
  | { kind: 'pick' }
  | { kind: 'load' }
  | { kind: 'bad'; reason: BadReason; name: string; message: string }
  | { kind: 'result'; error?: string }
  | { kind: 'saving' }
  | { kind: 'done'; plan: ImportPlan };

/** Reads a 1Money backup, shows what is in it, lets the person sort out unclear operations and saves. */
export function Import1MoneyFlow() {
  const [stage, setStage] = useState<Stage>({ kind: 'pick' });
  const [draft, setDraft] = useState<Draft | null>(null);
  /** Changes when the person cancels or starts again, so a late answer is ignored. */
  const run = useRef(0);
  useEffect(
    () => () => {
      run.current++;
    },
    [],
  );

  const load = async (file: PickedFile) => {
    const id = ++run.current;
    setStage({ kind: 'load' });
    try {
      // The pause also lets the loader appear before the reading takes the thread.
      await pause(MIN_LOADER_MS);
      const data = await import1moneyService.read(await file.bytes());
      const [existing, options] = await Promise.all([import1moneyService.loadExisting(), import1moneyService.defaultOptions()]);
      if (id !== run.current) return;
      setDraft({ data, existing, options });
      setStage({ kind: 'result' });
    } catch (e) {
      if (id !== run.current) return;
      const reason = e instanceof Import1MoneyError ? e.reason : 'failed';
      setStage({ kind: 'bad', reason, name: file.name, message: e instanceof Error ? e.message : String(e) });
    }
  };

  const choose = async () => {
    const id = run.current;
    try {
      const file = await pickFile();
      if (file && id === run.current) await load(file);
    } catch (e) {
      setStage({ kind: 'bad', reason: 'failed', name: '', message: e instanceof Error ? e.message : String(e) });
    }
  };

  const save = async () => {
    if (!draft) return;
    setStage({ kind: 'saving' });
    await pause(MIN_LOADER_MS);
    try {
      const plan = await import1moneyService.save(draft.data, draft.options);
      setStage({ kind: 'done', plan });
    } catch (e) {
      setStage({ kind: 'result', error: e instanceof Error ? e.message : String(e) });
    }
  };

  switch (stage.kind) {
    case 'pick':
      return <Pick onChoose={choose} onFile={load} />;
    case 'load':
      return (
        <Loader
          saving={false}
          onCancel={() => {
            run.current++;
            setStage({ kind: 'pick' });
          }}
        />
      );
    case 'saving':
      return <Loader saving />;
    case 'bad':
      return <Bad reason={stage.reason} name={stage.name} message={stage.message} onChoose={choose} />;
    case 'result':
      return draft && <ResultView draft={draft} onChange={(options) => setDraft({ ...draft, options })} error={stage.error} onSave={save} onCancel={leave} />;
    case 'done':
      return draft && <Done plan={stage.plan} data={draft.data} />;
  }
}

function leave() {
  if (router.canGoBack()) router.back();
  else router.replace('/data');
}

function Pick({ onChoose, onFile }: { onChoose: () => void; onFile: (f: PickedFile) => void }) {
  const theme = useTheme();
  const wide = useIsWide();
  const [over, setOver] = useState(false);
  const drop = useRef(onFile);
  useEffect(() => {
    drop.current = onFile;
  });
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onOver = (e: DragEvent) => {
      e.preventDefault();
      setOver(true);
    };
    const onLeave = (e: DragEvent) => {
      if (!e.relatedTarget) setOver(false);
    };
    const onDrop = (e: DragEvent) => {
      // Without this the browser opens the file instead of the app.
      e.preventDefault();
      setOver(false);
      const file = e.dataTransfer?.files[0];
      if (file) drop.current({ name: file.name, bytes: async () => new Uint8Array(await file.arrayBuffer()) });
    };
    window.addEventListener('dragover', onOver);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, []);
  return (
    <Screen>
      <Pressable
        onPress={onChoose}
        accessibilityRole="button"
        accessibilityLabel={tt.pick.button}
        style={{
          borderWidth: 1.5,
          borderStyle: 'dashed',
          borderColor: theme.colors.primary,
          borderRadius: theme.radius.card,
          backgroundColor: over ? theme.colors.primarySoft : theme.colors.surface,
          paddingVertical: 32,
          paddingHorizontal: 20,
          alignItems: 'center',
          gap: 14,
          marginBottom: 10,
        }}
      >
        <IconBadge icon="file-upload-outline" color={theme.colors.primarySoft} background={theme.colors.primarySoft} iconColor={theme.colors.primary} size={56} />
        <ThemedText style={{ fontSize: 17, fontWeight: '600' }}>{wide ? tt.pick.titleDrop : tt.pick.title}</ThemedText>
        <ThemedText style={{ fontSize: 14, color: theme.colors.textMuted, textAlign: 'center', maxWidth: 290 }}>{tt.pick.text}</ThemedText>
        <View style={{ height: 48, paddingHorizontal: 28, borderRadius: 24, backgroundColor: theme.colors.primary, justifyContent: 'center' }}>
          <ThemedText style={{ fontWeight: '600', color: theme.colors.onPrimary }}>{tt.pick.button}</ThemedText>
        </View>
      </Pressable>
      <Card style={{ padding: 16, paddingVertical: 16, gap: 10 }}>
        <ThemedText style={{ fontSize: 14, fontWeight: '600' }}>{tt.pick.whatTitle}</ThemedText>
        <ThemedText style={{ fontSize: 14, color: theme.colors.textMuted }}>{tt.pick.what}</ThemedText>
        <ThemedText style={{ fontSize: 14, color: theme.colors.textMuted }}>{tt.pick.safe}</ThemedText>
      </Card>
    </Screen>
  );
}

function Loader({ saving, onCancel }: { saving: boolean; onCancel?: () => void }) {
  const theme = useTheme();
  const title = saving ? tt.load.saving : tt.load.reading;
  return (
    <Screen>
      <Card style={{ paddingVertical: 22, paddingHorizontal: 18, gap: 18 }}>
        <View>
          <ThemedText style={{ fontSize: 18, fontWeight: '600' }}>{title}</ThemedText>
          <ThemedText style={{ marginTop: 4, fontSize: 14, color: theme.colors.textMuted }}>{saving ? tt.load.savingText : tt.load.readingText}</ThemedText>
        </View>
        <ProgressBar label={title} />
      </Card>
      <ThemedText variant="caption" style={{ textAlign: 'center', marginHorizontal: 8, marginTop: 4, marginBottom: 14 }}>
        {saving ? tt.load.savingNote : tt.load.readingNote}
      </ThemedText>
      {onCancel && <Button title={t.common.cancel} kind="muted" onPress={onCancel} />}
    </Screen>
  );
}

function Bad({ reason, name, message, onChoose }: { reason: BadReason; name: string; message: string; onChoose: () => void }) {
  const theme = useTheme();
  const text = tt.bad[reason];
  return (
    <Screen>
      <Hero icon="file-remove-outline" tone="bad" title={text.title} text={fmt(text.text, { name, message })} />
      <Card style={{ padding: 16, paddingVertical: 16, gap: 6 }}>
        <ThemedText style={{ fontSize: 14, fontWeight: '600' }}>{tt.bad.tipTitle}</ThemedText>
        <ThemedText style={{ fontSize: 14, color: theme.colors.textMuted }}>{text.tip}</ThemedText>
      </Card>
      <Button title={tt.bad.other} onPress={onChoose} />
    </Screen>
  );
}

function Done({ plan, data }: { plan: ImportPlan; data: ImportData }) {
  const theme = useTheme();
  const { setPeriod, setAccountId } = useFilters();
  const { added, accounts, duplicates, unresolved } = plan.summary;
  const total = added.expense + added.income + added.transfer + added.adjustment;
  const n = (v: number) => formatNumber(v, 0);
  const first = plan.budgets.reduce<string | null>((m, b) => (!m || b.month < m ? b.month : m), null);
  const rows: [string, string][] = [
    [tt.done.operations, n(total)],
    [tt.done.accounts, n(accounts.length)],
    [tt.done.categories, n(plan.summary.categories)],
  ];
  if (first && data.budgetsUntil) rows.push([tt.done.limits, fmt(tt.done.limitsValue, { count: months(monthsBetween(first, data.budgetsUntil)) })]);
  if (duplicates.length) rows.push([tt.done.duplicates, n(duplicates.length)]);
  if (unresolved.length) rows.push([tt.done.left, n(unresolved.length)]);

  const open = () => {
    // The history may end long ago: open the feed where its last operation is.
    const last = plan.transactions.reduce((m, x) => (x.date > m ? x.date : m), '');
    if (last) {
      const [y, m, d] = last.split('-').map(Number) as [number, number, number];
      setPeriod(periodContaining('month', new Date(y, m - 1, d)));
    }
    setAccountId(null);
    setFeedFilter(EMPTY_FILTER);
    router.dismissTo('/transactions');
  };
  return (
    <Screen>
      <Hero icon="check-circle-outline" tone="good" title={tt.done.title}>
        <View style={{ alignSelf: 'stretch', marginTop: 6 }}>
          {rows.map(([name, value]) => (
            <View key={name} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 9, borderTopWidth: 1, borderTopColor: theme.colors.surface2 }}>
              <ThemedText style={{ flexShrink: 1 }}>{name}</ThemedText>
              <ThemedText style={{ fontWeight: '600', fontVariant: ['tabular-nums'] }}>{value}</ThemedText>
            </View>
          ))}
        </View>
      </Hero>
      <View style={{ gap: 10 }}>
        <Button title={tt.done.open} onPress={open} />
        <Button title={tt.done.back} kind="muted" onPress={leave} />
      </View>
    </Screen>
  );
}
