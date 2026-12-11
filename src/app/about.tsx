import Constants from 'expo-constants';
import { View } from 'react-native';

import { Card, IconBadge, Screen, ThemedText } from '@/components';
import { fmt, t } from '@/i18n';
import { useTheme } from '@/theme';
import { WebModalFrame } from '@/components/WebModalFrame';

function AboutScreenBody() {
  const theme = useTheme();
  const version = Constants.expoConfig?.version ?? '1.0.0';
  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: theme.spacing.sm, paddingVertical: theme.spacing.xl }}>
        <IconBadge icon="wallet-outline" color={theme.colors.primary} size={72} shape="square" />
        <ThemedText variant="title">{t.about.name}</ThemedText>
        <ThemedText variant="caption">{fmt(t.about.version, { version })}</ThemedText>
      </View>
      <Card style={{ padding: theme.spacing.lg, gap: theme.spacing.md }}>
        <ThemedText style={{ lineHeight: 21 }}>{t.about.text}</ThemedText>
        <ThemedText variant="caption" style={{ lineHeight: 19 }}>
          {t.about.privacy}
        </ThemedText>
      </Card>
    </Screen>
  );
}

/** On a wide web window it opens as a compact window over the page (see WebModalFrame). */
export default function AboutScreen() {
  return (
    <WebModalFrame title={t.about.title} width={560}>
      <AboutScreenBody />
    </WebModalFrame>
  );
}
