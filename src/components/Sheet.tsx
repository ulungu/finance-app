import { View } from 'react-native';

import { useTheme } from '@/theme';

/** The little handle at the top of a bottom sheet (style Б: 40×5, rounded). */
export function SheetGrabber() {
  const theme = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: theme.colors.grabber, marginTop: 8, marginBottom: 4 }}
    />
  );
}
