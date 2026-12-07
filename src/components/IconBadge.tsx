import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { View } from 'react-native';

import { useTheme } from '@/theme';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

/**
 * Colored avatar with an icon. Accounts use the rounded square (`.av`), categories and operations the circle (`.av.rd`).
 * `star` adds the yellow «main account» badge in the corner.
 */
export function IconBadge({
  icon,
  color,
  size = 46,
  shape = 'round',
  iconColor = '#FFFFFF',
  background,
  star = false,
}: {
  icon: string;
  color: string;
  size?: number;
  shape?: 'round' | 'square';
  iconColor?: string;
  background?: string;
  star?: boolean;
}) {
  const theme = useTheme();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: shape === 'round' ? size / 2 : Math.round(size * 0.3),
        backgroundColor: background ?? color,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <MaterialCommunityIcons name={icon as IconName} size={Math.round(size * 0.48)} color={iconColor} />
      {star && (
        <View
          style={{
            position: 'absolute',
            right: -3,
            bottom: -3,
            width: 18,
            height: 18,
            borderRadius: 9,
            backgroundColor: '#F2B233',
            borderWidth: 2,
            borderColor: theme.colors.surface,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <MaterialCommunityIcons name="star" size={9} color="#FFFFFF" />
        </View>
      )}
    </View>
  );
}
