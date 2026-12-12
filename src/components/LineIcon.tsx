import Svg, { Circle, Path } from 'react-native-svg';

/** Stroke icons drawn on the style Б board (24×24, round caps). */
export const LINE_ICONS = {
  accounts: 'M3 7h18v12H3zM3 7l3-3h12l3 3M16 13h2',
  categories: 'M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z',
  transactions: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  budget: 'M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M12 12l7-7',
  overview: 'M4 20V10M10 20V4M16 20v-7M21 20H3',
  chevronDown: 'M6 9l6 6 6-6',
  chevronUp: 'M6 15l6-6 6 6',
  chevronLeft: 'M15 5l-7 7 7 7',
  chevronRight: 'M9 5l7 7-7 7',
  plus: 'M12 5v14M5 12h14',
  pencil: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  logo: 'M5 9h14M5 15h9',
  card: 'M3 6h18v12H3zM3 10h18M7 15h3',
} as const;

export type LineIconName = keyof typeof LINE_ICONS | 'search';

export function LineIcon({
  name,
  size = 22,
  color,
  strokeWidth = 1.8,
}: {
  name: LineIconName;
  size?: number;
  color: string;
  strokeWidth?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      {name === 'search' ? (
        <>
          <Circle cx={11} cy={11} r={7} />
          <Path d="M20 20l-4-4" />
        </>
      ) : (
        <Path d={LINE_ICONS[name]} />
      )}
    </Svg>
  );
}
