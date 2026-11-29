import { AppText } from '@/components/AppText';
import { Button, IconName, Input, LinkButton, Screen } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { colors, radius, space } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, View } from 'react-native';

/** Israeli local numbers (050-1234567) → E.164 (+972501234567). */
function toE164(phone: string) {
  const digits = phone.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) return digits;
  if (digits.startsWith('0')) return '+972' + digits.slice(1);
  return '+' + digits;
}

const FEATURES: { icon: IconName; key: string }[] = [
  { icon: 'wallet-outline', key: 'auth.features.balance' },
  { icon: 'cart-outline', key: 'auth.features.shopping' },
  { icon: 'calendar-outline', key: 'auth.features.calendar' },
];

// US-1. Phone sign-in uses Supabase Auth's SMS provider (set it up in the dashboard).
// OPEN DECISION: WhatsApp first with SMS fallback, and Google sign-in.
export default function SignIn() {
  const { t } = useTranslation();
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);

  async function sendCode() {
    setBusy(true);
    const e164 = toE164(phone);
    const { error } = await supabase.auth.signInWithOtp({ phone: e164 });
    setBusy(false);
    if (error) return Alert.alert(t('common.error'), error.message);
    router.push({ pathname: '/(auth)/verify', params: { phone: e164 } });
  }

  return (
    <Screen>
      <View style={styles.hero}>
        <View style={styles.logo} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Ionicons name="home" size={38} color={colors.onBrand} />
          <View style={styles.logoBadge}>
            <Ionicons name="happy" size={18} color={colors.brand} />
          </View>
        </View>
        <AppText variant="display" center>
          {t('appName')}
        </AppText>
        <AppText variant="body" color={colors.textMuted} center>
          {t('auth.tagline')}
        </AppText>
      </View>

      <View style={styles.features}>
        {FEATURES.map((f) => (
          <View key={f.key} style={styles.feature}>
            <View style={styles.featureIcon}>
              <Ionicons name={f.icon} size={18} color={colors.brandDark} />
            </View>
            <AppText variant="label">{t(f.key)}</AppText>
          </View>
        ))}
      </View>

      <Input
        value={phone}
        onChangeText={setPhone}
        placeholder={t('auth.phonePlaceholder')}
        label={t('auth.phoneLabel')}
        icon="call-outline"
        keyboardType="phone-pad"
        autoComplete="tel"
      />
      <Button
        label={t('auth.sendCode')}
        onPress={sendCode}
        busy={busy}
        disabled={phone.length < 9}
        icon="chatbubble-ellipses-outline"
      />

      <View style={styles.orRow} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={styles.line} />
        <AppText variant="caption" color={colors.textMuted}>
          {t('auth.or')}
        </AppText>
        <View style={styles.line} />
      </View>

      {/* TODO (week 1): Google via supabase.auth.signInWithOAuth + expo-auth-session */}
      <Button
        label={t('auth.google')}
        kind="secondary"
        icon="logo-google"
        onPress={() => Alert.alert(t('common.comingSoon'))}
      />
      <LinkButton label={t('accessibility.link')} onPress={() => router.push('/accessibility')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: space.sm, marginBottom: space.sm },
  logo: {
    width: 84,
    height: 84,
    borderRadius: 28,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.sm,
  },
  logoBadge: {
    position: 'absolute',
    bottom: -6,
    end: -6,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.background,
  },
  features: {
    backgroundColor: colors.card,
    borderRadius: radius.card,
    padding: space.lg,
    gap: space.md,
    marginBottom: space.sm,
  },
  feature: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  featureIcon: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  line: { flex: 1, height: 1, backgroundColor: colors.border },
});
