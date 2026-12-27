import { skyScreenLayout } from '@/components/SkyScreen';
import { sky } from '@/lib/theme';
import { Stack } from 'expo-router';

// The landlord's area: business-like and clean (spec §11). No access to bills, shopping or calendar.
export default function LandlordLayout() {
  return <Stack screenLayout={skyScreenLayout} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: sky[0] } }} />;
}
