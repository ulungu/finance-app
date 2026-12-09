import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Button, Card, ThemedText } from '@/components';
import { CURRENCIES, CURRENCY_INFO, type CurrencyCode } from '@/domain/currency';
import { toIsoDate } from '@/domain/period';
import { useDbQuery } from '@/hooks';
import { fmt, t } from '@/i18n';
import { ratesRepository } from '@/repositories/rates';
import { settingsRepository } from '@/repositories/settings';
import { RATES_AUTOLOAD, refreshRates, setManualRate } from '@/services/rates/ratesService';
import { useTheme } from '@/theme';

const s = t.settings;

function shortDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

function formatRate(v: number): string {
  return String(Math.round(v * 10000) / 10000).replace('.', ',');
}

/** Курсы валют: last loaded rates, refresh from the bank (АПБ), manual override. On the web only the manual entry is offered. */
export function RatesSection() {
  const theme = useTheme();
  const { data: latest } = useDbQuery(() => ratesRepository.latest());
  const { data: updatedAt } = useDbQuery(() => settingsRepository.get('ratesUpdatedAt'));
  const { data: provider } = useDbQuery(() => settingsRepository.get('ratesProvider'));
  const [status, setStatus] = useState<'idle' | 'loading' | 'ok' | 'fail'>('idle');
  const [editing, setEditing] = useState<CurrencyCode | null>(null);
  const [draft, setDraft] = useState('');
  const [draftError, setDraftError] = useState(false);

  async function refresh() {
    setStatus('loading');
    const res = await refreshRates();
    setStatus(res.ok ? 'ok' : 'fail');
  }

  async function saveManual(code: CurrencyCode) {
    const v = Number(draft.replace(',', '.'));
    if (!(v > 0)) return setDraftError(true);
    await setManualRate(toIsoDate(new Date()), code, v);
    setEditing(null);
  }

  const statusText =
    status === 'loading' ? s.refreshing : status === 'ok' ? s.refreshOk : status === 'fail' ? s.refreshFail : null;

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <ThemedText variant="caption">{s.rates}</ThemedText>
      <Card>
        {CURRENCIES.filter((c) => c !== 'PRB').map((code) => {
          const r = latest?.[code];
          const isEditing = editing === code;
          return (
            <Pressable
              key={code}
              onPress={() => {
                setEditing(code);
                setDraft(r ? formatRate(r.rateToPrb) : '');
                setDraftError(false);
              }}
              style={{ paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.md, gap: theme.spacing.xs }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <ThemedText style={{ flex: 1 }}>{CURRENCY_INFO[code].name}</ThemedText>
                <ThemedText style={{ fontWeight: theme.fontWeight.medium }}>
                  {r ? fmt(s.rateLine, { code, rate: formatRate(r.rateToPrb) }) : s.noRate}
                </ThemedText>
              </View>
              {r && !isEditing && (
                <ThemedText variant="caption" style={{ textAlign: 'right' }}>
                  {r.source === 'bank'
                    ? fmt(s.sourceBank, { bank: s.banks[provider ?? 'prb'], date: shortDate(r.date) })
                    : fmt(s.sourceManual, { date: shortDate(r.date) })}
                </ThemedText>
              )}
              {isEditing && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
                  <ThemedText variant="caption">1 {code} =</ThemedText>
                  <TextInput
                    value={draft}
                    onChangeText={(v) => {
                      setDraft(v);
                      setDraftError(false);
                    }}
                    keyboardType="decimal-pad"
                    autoFocus
                    style={{
            fontFamily: 'Onest_400Regular',
                      flex: 1,
                      backgroundColor: theme.colors.background,
                      borderRadius: theme.radius.sm,
                      borderWidth: 1,
                      borderColor: draftError ? theme.colors.expense : theme.colors.border,
                      paddingHorizontal: theme.spacing.md,
                      paddingVertical: theme.spacing.sm,
                      color: theme.colors.text,
                    }}
                  />
                  <ThemedText variant="caption">PRB</ThemedText>
                  <Pressable onPress={() => saveManual(code)} hitSlop={8}>
                    <ThemedText style={{ color: theme.colors.primary }}>{t.common.save}</ThemedText>
                  </Pressable>
                  <Pressable onPress={() => setEditing(null)} hitSlop={8}>
                    <ThemedText variant="caption">{t.common.cancel}</ThemedText>
                  </Pressable>
                </View>
              )}
              {isEditing && draftError && (
                <ThemedText style={{ color: theme.colors.expense, fontSize: theme.fontSize.sm }}>{s.rateInvalid}</ThemedText>
              )}
            </Pressable>
          );
        })}
      </Card>
      {RATES_AUTOLOAD ? (
        <>
          <ThemedText variant="caption">
            {updatedAt ? fmt(s.updatedAt, { date: new Date(updatedAt).toLocaleString('ru-RU') }) : s.neverUpdated}
          </ThemedText>
          <Button title={status === 'loading' ? s.refreshing : s.refreshRates} onPress={refresh} disabled={status === 'loading'} />
          {statusText && status !== 'loading' && (
            <ThemedText variant="caption" style={{ color: status === 'fail' ? theme.colors.expense : theme.colors.income }}>
              {statusText}
            </ThemedText>
          )}
          <ThemedText variant="caption">{s.manualHint}</ThemedText>
        </>
      ) : (
        <ThemedText variant="caption">{s.webRatesHint}</ThemedText>
      )}
    </View>
  );
}
