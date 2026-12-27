import '@/lib/i18n';
import { SessionProvider } from '@/lib/session';
import { skyScreenLayout } from '@/components/SkyScreen';
import { colors, sky } from '@/lib/theme';
import { Heebo_300Light, Heebo_400Regular, Heebo_500Medium, Heebo_700Bold, useFonts } from '@expo-google-fonts/heebo';
import { DarkTheme, ThemeProvider } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Heebo_300Light, Heebo_400Regular, Heebo_500Medium, Heebo_700Bold });

  useEffect(() => {
    if (fontsLoaded || fontError) SplashScreen.hideAsync();
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style="light" />
        {/* Desktop preview (web): show the app in a phone-width column instead of stretching it. */}
        <View style={Platform.OS === 'web' ? styles.webFrame : styles.fill}>
          {/* The sky behind every screen; screens are transparent so it shows through the glass. */}
          <LinearGradient colors={sky} style={StyleSheet.absoluteFill} />
          <ThemeProvider value={navTheme}>
            <Stack screenLayout={skyScreenLayout} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: sky[0] } }} />
          </ThemeProvider>
        </View>
      </SessionProvider>
    </SafeAreaProvider>
  );
}

// Navigation containers are transparent so the sky behind them shows through.
const navTheme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: 'transparent', card: 'transparent', text: colors.text, border: colors.border, primary: colors.brand },
};

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: sky[0] },
  webFrame: {
    flex: 1,
    width: '100%',
    maxWidth: 430,
    alignSelf: 'center',
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: colors.border,
    backgroundColor: sky[0],
    overflow: 'hidden',
  },
});
