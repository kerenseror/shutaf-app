import { sky } from '@/lib/theme';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

/**
 * The sky behind one screen. Navigators keep screens you left mounted underneath the
 * current one, so every screen paints its own (opaque) sky instead of being transparent;
 * otherwise the screens below show through the glass. Used as `screenLayout` in
 * app/_layout.tsx and the tab layouts.
 */
export function SkyScreen({ children }: { children: ReactNode }) {
  return (
    <LinearGradient colors={sky} style={styles.fill}>
      {children}
    </LinearGradient>
  );
}

export const skyScreenLayout = ({ children }: { children: ReactNode }) => <SkyScreen>{children}</SkyScreen>;

const styles = StyleSheet.create({ fill: { flex: 1 } });
