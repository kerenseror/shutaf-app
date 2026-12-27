import { EmptyState, Loading, Screen } from '@/components/ui';
import { applyLanguage, Language } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { db } from '@/lib/db';
import { pickStartMembership } from '@/domain';
import { getLastApartment } from '@/lib/lastApartment';
import { Href, Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

/** Entry point: decides where the user goes (sign-in, onboarding, partner area or landlord area). */
export default function Index() {
  const { t } = useTranslation();
  const { session, loading } = useSession();
  const [target, setTarget] = useState<Href | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    setFailed(false);
    (async () => {
      try {
        const [{ data, error }, remembered] = await Promise.all([
          db
            .from('memberships')
            .select('apartment_id, role, joined_at, apartments(language)')
            .eq('user_id', session.user.id)
            .is('left_at', null)
            .order('joined_at', { ascending: false }),
          getLastApartment(),
        ]);
        if (error) throw error;
        if (cancelled) return;

        // The apartment chosen last in the switcher (if still a member), else the latest partner apartment.
        const choice = pickStartMembership(
          data.map((m) => ({
            apartmentId: m.apartment_id as string,
            role: m.role as 'partner' | 'landlord',
            joinedAt: m.joined_at as string,
            language: (m.apartments as unknown as { language: Language } | null)?.language,
          })),
          remembered,
        );
        if (choice.kind === 'partner') {
          const { apartmentId, language } = choice.membership;
          if (language) await applyLanguage(language);
          if (!cancelled) setTarget({ pathname: '/(partner)/[aptId]', params: { aptId: apartmentId } });
        } else if (choice.kind === 'landlord') {
          setTarget('/(landlord)');
        } else {
          setTarget('/(auth)/apartment');
        }
      } catch (e) {
        // Data API down, offline or a bad JWT: show a retry instead of spinning forever.
        console.warn('Loading memberships failed', e);
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session, attempt]);

  if (loading) return <Loading />;
  if (!session) return <Redirect href="/(auth)/sign-in" />;
  if (failed)
    return (
      <Screen>
        <View accessibilityLiveRegion="assertive" accessibilityRole="alert">
          <EmptyState
            icon="cloud-offline-outline"
            title={t('common.error')}
            body={t('common.loadFailed')}
            action={{ label: t('common.retry'), onPress: () => setAttempt((n) => n + 1) }}
          />
        </View>
      </Screen>
    );
  if (!target) return <Loading />;
  return <Redirect href={target} />;
}
