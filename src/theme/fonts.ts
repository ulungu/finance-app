import {
  Onest_300Light,
  Onest_400Regular,
  Onest_500Medium,
  Onest_600SemiBold,
  Onest_700Bold,
  Onest_800ExtraBold,
} from '@expo-google-fonts/onest';

/** Font files loaded at startup (see app/_layout.tsx). Onest is the typeface of the approved design (style Б). */
export const FONT_ASSETS = {
  Onest_300Light,
  Onest_400Regular,
  Onest_500Medium,
  Onest_600SemiBold,
  Onest_700Bold,
  Onest_800ExtraBold,
};

const BY_WEIGHT: Record<string, string> = {
  '100': 'Onest_300Light',
  '200': 'Onest_300Light',
  '300': 'Onest_300Light',
  '400': 'Onest_400Regular',
  normal: 'Onest_400Regular',
  '500': 'Onest_500Medium',
  '600': 'Onest_600SemiBold',
  '700': 'Onest_700Bold',
  bold: 'Onest_700Bold',
  '800': 'Onest_800ExtraBold',
  '900': 'Onest_800ExtraBold',
};

/**
 * On Android a custom font needs one family per weight; fontWeight alone would fall back to the system font.
 */
export function fontFamilyFor(weight?: string | number): string {
  return BY_WEIGHT[String(weight ?? '400')] ?? 'Onest_400Regular';
}
