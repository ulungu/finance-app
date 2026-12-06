import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';

import { useTheme } from '@/theme';
import type { IconName } from './IconBadge';

/** Colors from the prototype palette. */
export const PICKER_COLORS = [
  '#3B8FE0', '#4652B8', '#E0457A', '#EF9A2C', '#3FA466', '#E5534B', '#18A9BE', '#7B5B4B',
  '#B95ACB', '#0E9479', '#5C9E3A', '#5562C9', '#2FA6C2', '#D97C2B', '#8E6BD6', '#C2416E',
];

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
                borderRadius: 22,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: active ? color : theme.colors.surface,
                borderWidth: 1,
                borderColor: active ? color : theme.colors.border,
              }}
            >
              <MaterialCommunityIcons name={i as IconName} size={22} color={active ? '#FFFFFF' : theme.colors.textMuted} />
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
              backgroundColor: c,
              borderWidth: c === color ? 3 : 0,
              borderColor: theme.colors.text,
            }}
          />
        ))}
      </View>
    </View>
  );
}
