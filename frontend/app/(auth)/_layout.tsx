import { skyScreenLayout } from '@/components/SkyScreen';
import { sky } from '@/lib/theme';
import { Stack } from 'expo-router';

export default function AuthLayout() {
  return <Stack screenLayout={skyScreenLayout} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: sky[0] } }} />;
}
