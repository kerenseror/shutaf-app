import { AppText } from '@/components/AppText';
import { Button, Card, IconName, Input, LinkButton, Screen, Segmented } from '@/components/ui';
import { authErrorKey, isValidEmail, passwordProblem } from '@/domain';
import { signInWithEmail, signInWithGoogle, signUpWithEmail } from '@/lib/auth';
import { colors, MIN_TOUCH, radius, space } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

const FEATURES: { icon: IconName; key: string }[] = [
  { icon: 'wallet-outline', key: 'auth.features.balance' },
  { icon: 'cart-outline', key: 'auth.features.shopping' },
  { icon: 'calendar-outline', key: 'auth.features.calendar' },
];

// US-1 (decided 13.12): email + password, or Google. Supabase Auth, PKCE flow.
export default function SignIn() {
  const { t, i18n } = useTranslation();
  // On the web (desktop preview) 'end' doesn't follow <html dir>, so place the eye explicitly.
  const rtl = i18n.dir() === 'rtl';
  const eyeSide = Platform.OS === 'web' ? (rtl ? { left: 4 } : { right: 4 }) : { end: 4 };
  // Keep the typed password clear of the eye button.
  const eyeRoom =
    Platform.OS === 'web' ? (rtl ? { paddingLeft: MIN_TOUCH } : { paddingRight: MIN_TOUCH }) : { paddingEnd: MIN_TOUCH };
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState<'email' | 'google' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const signup = mode === 'signup';
  const pwProblem = signup && password ? passwordProblem(password) : null;
  const canSubmit = isValidEmail(email) && password.length > 0 && (!signup || (name.trim() && !pwProblem));

  async function submit() {
    setError(null);
    setNotice(null);
    setBusy('email');
    if (signup) {
      const { error: e, needsConfirmation } = await signUpWithEmail(name, email, password);
      if (e) setError(t(`auth.errors.${authErrorKey(e)}`));
      else if (needsConfirmation) setNotice(t('auth.checkEmail', { email: email.trim() }));
      else router.replace('/'); // signed in right away (email confirmation is off)
      setBusy(null);
    } else {
      const { error: e, signedIn } = await signInWithEmail(email, password);
      setBusy(null);
      if (e) setError(t(`auth.errors.${authErrorKey(e)}`));
      else if (signedIn) router.replace('/');
      else setError(t('auth.errors.unknown')); // the server said OK but gave us no session
    }
  }

  async function google() {
    setError(null);
    setBusy('google');
    const { error: e } = await signInWithGoogle();
    setBusy(null);
    const key = e ? authErrorKey(e) : null;
    if (key && key !== 'cancelled') setError(t(`auth.errors.${key}`));
    else if (!e) router.replace('/');
  }

  return (
    <Screen>
      <View style={styles.hero}>
        <View style={styles.logo} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Ionicons name="home" size={36} color={colors.onBrand} />
          <View style={styles.logoBadge}>
            <Ionicons name="happy" size={17} color={colors.brand} />
          </View>
        </View>
        <AppText variant="display" center>
          {t('appName')}
        </AppText>
        <AppText variant="body" color={colors.textMuted} center>
          {t('auth.tagline')}
        </AppText>
      </View>

      {!signup && (
        <View style={styles.features}>
          {FEATURES.map((f) => (
            <View key={f.key} style={styles.feature}>
              <View style={styles.featureIcon}>
                <Ionicons name={f.icon} size={17} color={colors.brandDark} />
              </View>
              <AppText variant="label">{t(f.key)}</AppText>
            </View>
          ))}
        </View>
      )}

      <Segmented
        value={mode}
        onChange={(m) => {
          setMode(m);
          setError(null);
          setNotice(null);
        }}
        options={[
          { value: 'signin', label: t('auth.tabSignIn') },
          { value: 'signup', label: t('auth.tabSignUp') },
        ]}
      />

      <Card>
        {signup && (
          <Input
            label={t('auth.nameLabel')}
            placeholder={t('auth.nameLabel')}
            icon="person-outline"
            value={name}
            onChangeText={setName}
            autoComplete="name"
            textContentType="name"
          />
        )}
        <Input
          label={t('auth.emailLabel')}
          placeholder="name@example.com"
          icon="mail-outline"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType={signup ? 'username' : 'emailAddress'}
          style={{ textAlign: 'left', writingDirection: 'ltr' }}
        />
        <View>
          <Input
            label={t('auth.passwordLabel')}
            placeholder={t('auth.passwordLabel')}
            icon="lock-closed-outline"
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            style={eyeRoom}
            autoComplete={signup ? 'new-password' : 'current-password'}
            textContentType={signup ? 'newPassword' : 'password'}
          />
          <Pressable
            onPress={() => setShowPassword((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
            style={[styles.eye, eyeSide]}
            hitSlop={6}
          >
            <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.textMuted} />
          </Pressable>
        </View>
        {signup && (
          <AppText variant="caption" color={pwProblem ? colors.negative : colors.textMuted}>
            {pwProblem ? t(`auth.password.${pwProblem}`) : t('auth.password.rule')}
          </AppText>
        )}

        {!!error && (
          <View style={[styles.message, styles.errorBox]} accessibilityLiveRegion="assertive" accessibilityRole="alert">
            <Ionicons name="alert-circle" size={18} color={colors.negative} />
            <AppText variant="caption" color={colors.negative} style={{ flex: 1 }}>
              {error}
            </AppText>
          </View>
        )}
        {!!notice && (
          <View style={[styles.message, styles.noticeBox]} accessibilityLiveRegion="polite">
            <Ionicons name="mail-unread-outline" size={18} color={colors.positive} />
            <AppText variant="caption" color={colors.positive} style={{ flex: 1 }}>
              {notice}
            </AppText>
          </View>
        )}

        <Button
          label={signup ? t('auth.signUp') : t('auth.signIn')}
          onPress={submit}
          busy={busy === 'email'}
          disabled={!canSubmit || busy !== null}
          icon={signup ? 'person-add-outline' : 'log-in-outline'}
        />
        {!signup && <LinkButton label={t('auth.forgot')} onPress={() => router.push('/(auth)/forgot-password')} />}
      </Card>

      <View style={styles.orRow} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={styles.line} />
        <AppText variant="caption" color={colors.textMuted}>
          {t('auth.or')}
        </AppText>
        <View style={styles.line} />
      </View>

      <Button
        label={t('auth.google')}
        kind="secondary"
        icon="logo-google"
        onPress={google}
        busy={busy === 'google'}
        disabled={busy !== null}
      />
      <LinkButton label={t('accessibility.link')} onPress={() => router.push('/accessibility')} />
      <LinkButton label={t('privacy.link')} onPress={() => router.push('/privacy')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: space.xs, marginBottom: space.xs },
  logo: {
    width: 78,
    height: 78,
    borderRadius: 26,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.sm,
  },
  logoBadge: {
    position: 'absolute',
    bottom: -6,
    end: -6,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.background,
  },
  features: { backgroundColor: colors.card, borderRadius: radius.card, padding: space.lg, gap: space.md },
  feature: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  featureIcon: {
    width: 32,
    height: 32,
    borderRadius: 11,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eye: {
    position: 'absolute',
    top: 2,
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  message: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: 12, padding: space.md },
  errorBox: { backgroundColor: colors.negativeSoft },
  noticeBox: { backgroundColor: colors.positiveSoft },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  line: { flex: 1, height: 1, backgroundColor: colors.border },
});
