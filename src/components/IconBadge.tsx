import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { View } from 'react-native';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

/** Round colored badge with a white icon (accounts, categories). */
export function IconBadge({ icon, color, size = 40 }: { icon: string; color: string; size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <MaterialCommunityIcons name={icon as IconName} size={size * 0.55} color="#FFFFFF" />
    </View>
  );
}
