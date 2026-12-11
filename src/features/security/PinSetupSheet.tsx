import { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PinPad, ThemedText } from '@/components';
import { fmt, t } from '@/i18n';
import { PIN_LENGTH, pinService, waitText } from '@/services/security/pinService';
import { useTheme } from '@/theme';

export type PinFlow = 'enable' | 'change' | 'disable';

type Step = 'current' | 'new' | 'repeat';

/**
 * Full-screen PIN dialog for settings:
 * enable = new + repeat; change = current + new + repeat; disable = current.
 */
export function PinSetupSheet({ flow, onDone, onClose }: { flow: PinFlow; onDone: () => void; onClose: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const s = t.security;
  const [step, setStep] = useState<Step>(flow === 'enable' ? 'new' : 'current');
  const [value, setValue] = useState('');
  const [first, setFirst] = useState('');
  const [error, setError] = useState<string | undefined>();

  const title = { current: s.enterCurrent, new: s.enterNew, repeat: s.repeatNew }[step];
  const hint = step === 'new' ? s.newHint : undefined;

  async function complete(pin: string) {
    if (step === 'current') {
      const check = await pinService.verify(pin);
      if (!check.ok) {
        setError(check.waitMs > 0 ? fmt(s.tooManyAttempts, { time: waitText(check.waitMs) }) : s.wrongPin);
        setValue('');
        return;
      }
      if (flow === 'disable') {
        await pinService.disable();
        return onDone();
      }
      setStep('new');
    } else if (step === 'new') {
      setFirst(pin);
      setStep('repeat');
    } else {
      if (pin !== first) {
        setError(s.mismatch);
        setFirst('');
        setValue('');
        setStep('new');
        return;
      }
      await pinService.set(pin);
      return onDone();
    }
    setValue('');
  }

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: theme.colors.background, paddingTop: insets.top, paddingBottom: insets.bottom }}>
        <Pressable onPress={onClose} style={{ alignSelf: 'flex-start', padding: theme.spacing.lg }}>
          <ThemedText style={{ color: theme.colors.primary, fontWeight: '600' }}>{t.common.cancel}</ThemedText>
        </Pressable>
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <PinPad
            title={title}
            hint={hint}
            error={error}
            value={value}
            length={PIN_LENGTH}
            onChange={(v) => {
              setValue(v);
              setError(undefined);
            }}
            onComplete={(pin) => void complete(pin)}
          />
        </View>
      </View>
    </Modal>
  );
}
