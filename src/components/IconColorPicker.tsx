import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import { CATEGORY_PALETTE, useTheme, withAlpha } from '@/theme';
import type { IconName } from './IconBadge';

/** Colours of style Б (stored as the light variant; the dark theme shows its twin). */
export const PICKER_COLORS = CATEGORY_PALETTE.map(([light]) => light);

export function IconColorPicker({
  icons,
  icon,
  color,
  onIcon,
  onColor,
}: {
  icons: string[];
  icon: string;
  color: string;
  onIcon: (i: string) => void;
  onColor: (c: string) => void;
}) {
  const theme = useTheme();
  const shown = theme.cat(color);
  return (
    <View style={{ gap: theme.spacing.md }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
        {icons.map((i) => {
          const active = i === icon;
          return (
            <Pressable
              key={i}
              onPress={() => onIcon(i)}
              style={{
                width: 44,
                height: 44,
                borderRadius: 14,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: active ? withAlpha(shown, 0.16) : theme.colors.muted,
                borderWidth: 1.5,
                borderColor: active ? shown : 'transparent',
              }}
            >
              <MaterialCommunityIcons name={i as IconName} size={22} color={active ? shown : theme.colors.textMuted} />
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
        {PICKER_COLORS.map((c) => (
          <Pressable
            key={c}
            onPress={() => onColor(c)}
            style={{
              width: 32,
              height: 32,
              borderRadius: 16,
              backgroundColor: theme.cat(c),
              borderWidth: theme.cat(c) === shown ? 3 : 0,
              borderColor: theme.colors.text,
            }}
          />
        ))}
      </View>
    </View>
  );
}
