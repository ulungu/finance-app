import {
  Manrope_300Light,
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
} from '@expo-google-fonts/manrope';

/** Font files loaded at startup (see app/_layout.tsx). Manrope is the prototype's typeface. */
export const FONT_ASSETS = {
  Manrope_300Light,
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
};

const BY_WEIGHT: Record<string, string> = {
  '100': 'Manrope_300Light',
  '200': 'Manrope_300Light',
  '300': 'Manrope_300Light',
  '400': 'Manrope_400Regular',
  normal: 'Manrope_400Regular',
  '500': 'Manrope_500Medium',
  '600': 'Manrope_600SemiBold',
  '700': 'Manrope_700Bold',
  bold: 'Manrope_700Bold',
  '800': 'Manrope_800ExtraBold',
  '900': 'Manrope_800ExtraBold',
};

/**
 * On Android a custom font needs one family per weight; fontWeight alone would fall back to the system font.
 */
export function fontFamilyFor(weight?: string | number): string {
  return BY_WEIGHT[String(weight ?? '400')] ?? 'Manrope_400Regular';
}
