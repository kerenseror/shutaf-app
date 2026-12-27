import { AppText } from '@/components/AppText';
import { Button, Loading, Screen } from '@/components/ui';
import { authErrorKey } from '@/domain';
import { completeAuthFromUrl } from '@/lib/auth';
import { colors } from '@/lib/theme';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Deep link target after Google sign-in on Neon Auth
 * (shutaf://auth-callback?neon_auth_session_verifier=…, or exp://…/--/auth-callback in Expo Go).
 * Usually openAuthSessionAsync catches the URL first; this screen covers Android
 * opening the link as a new screen instead.
 */
export default function AuthCallback() {
  const { t } = useTranslation();
  const url = Linking.useURL();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!url) return;
    completeAuthFromUrl(url).then(({ error: e }) => {
      if (e) return setError(t(`auth.errors.${authErrorKey(e)}`));
      router.replace('/');
    });
  }, [url, t]);

  if (!error) return <Loading label={t('auth.signingIn')} />;
  return (
    <Screen>
      <AppText variant="heading">{t('auth.linkFailed')}</AppText>
      <AppText variant="body" color={colors.textMuted}>
        {error}
      </AppText>
      <Button label={t('auth.backToSignIn')} onPress={() => router.replace('/(auth)/sign-in')} />
    </Screen>
  );
}
