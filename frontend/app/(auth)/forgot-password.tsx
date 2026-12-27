import { AppText } from '@/components/AppText';
import { Button, Input, LinkButton, Screen } from '@/components/ui';
import { authErrorKey, isValidEmail, passwordProblem } from '@/domain';
import { resetPassword, sendResetCode, signInWithEmail } from '@/lib/auth';
import { colors, space } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

/**
 * Forgot password, in two steps and without leaving the app:
 * 1. email → Neon Auth emails a 6-digit code;
 * 2. code + new password → password changed, and we sign in with it.
 */
export default function ForgotPassword() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const problem = password ? passwordProblem(password) : null;

  async function send() {
    setBusy(true);
    setError(null);
    const { error: e } = await sendResetCode(email);
    setBusy(false);
    if (e) setError(t(`auth.errors.${authErrorKey(e)}`));
    else setStep('code');
  }

  async function save() {
    setBusy(true);
    setError(null);
    const { error: e } = await resetPassword(email, code, password);
    if (e) {
      setBusy(false);
      return setError(t(`auth.errors.${authErrorKey(e)}`));
    }
    // Password changed. Sign in with it; if that doesn't stick, send them to sign-in to try there.
    const { signedIn } = await signInWithEmail(email, password);
    setBusy(false);
    router.replace(signedIn ? '/' : '/(auth)/sign-in');
  }

  return (
    <Screen>
      <View style={styles.icon} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Ionicons name="key-outline" size={30} color={colors.brandDark} />
      </View>
      <AppText variant="title" center>
        {t('auth.forgotTitle')}
      </AppText>
      <AppText variant="body" color={colors.textMuted} center accessibilityLiveRegion="polite">
        {step === 'email' ? t('auth.forgotBody') : t('auth.resetSent', { email: email.trim() })}
      </AppText>

      {step === 'email' ? (
        <Input
          label={t('auth.emailLabel')}
          placeholder="name@example.com"
          icon="mail-outline"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          style={{ textAlign: 'left', writingDirection: 'ltr' }}
        />
      ) : (
        <>
          <Input
            label={t('auth.resetCodeLabel')}
            placeholder="123456"
            icon="keypad-outline"
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={6}
            style={{ textAlign: 'left', writingDirection: 'ltr' }}
          />
          <Input
            label={t('auth.newPasswordLabel')}
            placeholder={t('auth.newPasswordLabel')}
            icon="lock-closed-outline"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
          />
          <AppText variant="caption" color={problem ? colors.negative : colors.textMuted}>
            {problem ? t(`auth.password.${problem}`) : t('auth.password.rule')}
          </AppText>
        </>
      )}

      {!!error && (
        <AppText variant="caption" color={colors.negative} accessibilityRole="alert">
          {error}
        </AppText>
      )}

      {step === 'email' ? (
        <Button
          label={t('auth.sendReset')}
          onPress={send}
          busy={busy}
          disabled={!isValidEmail(email)}
          icon="paper-plane-outline"
        />
      ) : (
        <>
          <Button
            label={t('auth.saveNewPassword')}
            onPress={save}
            busy={busy}
            disabled={code.trim().length < 6 || !password || !!problem}
          />
          <LinkButton label={t('auth.resendCode')} onPress={send} />
        </>
      )}
      <LinkButton label={t('auth.backToSignIn')} onPress={() => router.back()} />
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
});
