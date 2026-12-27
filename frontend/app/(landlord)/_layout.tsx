import { Stack } from 'expo-router';

// The landlord's area: business-like and clean (spec §11). No access to bills, shopping or calendar.
export default function LandlordLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
