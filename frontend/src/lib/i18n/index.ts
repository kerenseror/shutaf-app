import { getLocales } from 'expo-localization';
import * as Updates from 'expo-updates';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { I18nManager, Platform } from 'react-native';
import en from './en.json';
import he from './he.json';

export type Language = 'he' | 'en';

const deviceLanguage: Language = getLocales()[0]?.languageCode === 'en' ? 'en' : 'he';

i18n.use(initReactI18next).init({
  resources: { he: { translation: he }, en: { translation: en } },
  lng: deviceLanguage,
  fallbackLng: 'he',
  interpolation: { escapeValue: false },
});

I18nManager.allowRTL(true);

/** Desktop preview (web): the page direction comes from <html dir>, no reload needed. */
function setWebDirection(language: Language) {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  document.documentElement.dir = language === 'he' ? 'rtl' : 'ltr';
  document.documentElement.lang = language;
}
setWebDirection(deviceLanguage);

/**
 * Switch to the apartment's language (spec §3: each apartment chooses he/en).
 * React Native only applies an RTL/LTR change after a reload, so we reload when the direction flips.
 */
export async function applyLanguage(language: Language) {
  await i18n.changeLanguage(language);
  if (Platform.OS === 'web') return setWebDirection(language);
  const rtl = language === 'he';
  if (I18nManager.isRTL !== rtl) {
    I18nManager.forceRTL(rtl);
    await Updates.reloadAsync();
  }
}

export default i18n;
