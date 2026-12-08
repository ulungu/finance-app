import { Platform, useWindowDimensions } from 'react-native';

/** Desktop layout (style Б «Веб»): a web window at least 900px wide. */
export function useIsWide(): boolean {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= 900;
}
