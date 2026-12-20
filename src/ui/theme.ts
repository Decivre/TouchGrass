import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';

export function usePalette() {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  return Colors[scheme];
}
