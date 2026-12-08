import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { View } from 'react-native';

import { useTheme, withAlpha } from '@/theme';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

const GLYPHS = MaterialCommunityIcons.glyphMap as Record<string, number>;

/** Style Б draws line icons: use the «-outline» variant of a stored icon when the set has one. */
export function lineIcon(name: string): IconName {
  if (name.endsWith('-outline')) return name as IconName;
  return (GLYPHS[`${name}-outline`] != null ? `${name}-outline` : name) as IconName;
}

/**
 * Icon in a rounded square (style Б): by default a soft tint of the colour with the icon in that colour.
 * Passing `iconColor` makes it a solid badge in `background ?? color` instead.
 * `star` adds the gold «main account» badge in the corner.
 */
export function IconBadge({
  icon,
  color,
  size = 42,
  shape = 'square',
  iconColor,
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
  const shown = theme.cat(color);
  const solid = iconColor != null;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: shape === 'round' ? size / 2 : Math.round(size * 0.33),
        backgroundColor: background ?? (solid ? shown : withAlpha(shown, theme.dark ? 0.2 : 0.14)),
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <MaterialCommunityIcons name={lineIcon(icon)} size={Math.round(size * 0.5)} color={iconColor ?? shown} />
      {star && (
        <View
          style={{
            position: 'absolute',
            right: -4,
            bottom: -4,
            width: 18,
            height: 18,
            borderRadius: 9,
            backgroundColor: theme.colors.star,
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
