import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * The apartment the user last chose in the switcher, kept on this device only
 * (expo-secure-store on the phone, localStorage in the desktop preview).
 * app/index.tsx opens it again next time, if the user still belongs to it.
 * Failures are ignored: the app then simply opens the latest apartment.
 */
const KEY = 'shutaf.lastApartment';

export async function getLastApartment(): Promise<string | null> {
  try {
    if (Platform.OS === 'web') return globalThis.localStorage?.getItem(KEY) ?? null;
    return await SecureStore.getItemAsync(KEY);
  } catch {
    return null;
  }
}

export async function setLastApartment(apartmentId: string | null): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (apartmentId) globalThis.localStorage?.setItem(KEY, apartmentId);
      else globalThis.localStorage?.removeItem(KEY);
      return;
    }
    if (apartmentId) await SecureStore.setItemAsync(KEY, apartmentId);
    else await SecureStore.deleteItemAsync(KEY);
  } catch {
    // Not critical: see above.
  }
}
