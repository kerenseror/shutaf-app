import { AppText } from '@/components/AppText';
import { Button, Input, LinkButton, Screen } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { colors, space } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, View } from 'react-native';

export default function Verify() {
  const { t } = useTranslation();
  const { phone } = useLocalSearchParams<{ phone: string }>();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  async function verify() {
    setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ phone, token: code, type: 'sms' });
    setBusy(false);
    if (error) return Alert.alert(t('common.error'), error.message);
    router.replace('/');
  }

  return (
    <Screen>
      <View style={styles.icon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Ionicons name="lock-closed" size={30} color={colors.brandDark} />
      </View>
      <AppText variant="title" center>
        {t('auth.codeLabel')}
      </AppText>
      <AppText variant="body" color={colors.textMuted} center>
        {t('auth.codeSent', { phone })}
      </AppText>
      <Input
        label={t('auth.codeLabel')}
        value={code}
        onChangeText={setCode}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={6}
        style={styles.code}
      />
      <Button label={t('auth.verify')} onPress={verify} busy={busy} disabled={code.length < 6} />
      <LinkButton label={t('auth.changeNumber')} onPress={() => router.back()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  icon: {
    alignSelf: 'center',
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.sm,
  },
  code: { textAlign: 'center', fontSize: 28, letterSpacing: 10 },
});
