import { AppText } from '@/components/AppText';
import { Button, Card, Input, Screen, Segmented } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { colors } from '@/lib/theme';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from 'react-native';

// US-2 (open an apartment) and US-3 / US-4 (join with a partner or landlord code).
export default function Apartment() {
  const { t, i18n } = useTranslation();
  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    const { error } =
      mode === 'create'
        ? await supabase.rpc('create_apartment', { name, language: i18n.language === 'en' ? 'en' : 'he' })
        : await supabase.rpc('join_apartment', { code });
    setBusy(false);
    if (error) return Alert.alert(t('common.error'), error.message);
    router.replace('/');
  }

  return (
    <Screen>
      <AppText variant="title">{t('apartment.title')}</AppText>
      <AppText variant="body" color={colors.textMuted}>
        {t('apartment.subtitle')}
      </AppText>

      <Segmented
        value={mode}
        onChange={setMode}
        options={[
          { value: 'create', label: t('apartment.tabCreate') },
          { value: 'join', label: t('apartment.tabJoin') },
        ]}
      />

      <Card>
        {mode === 'create' ? (
          <>
            <AppText variant="label">{t('apartment.nameLabel')}</AppText>
            <Input
              label={t('apartment.nameLabel')}
              icon="home-outline"
              value={name}
              onChangeText={setName}
              placeholder={t('apartment.namePlaceholder')}
            />
            <Button
              label={t('apartment.create')}
              onPress={run}
              busy={busy}
              disabled={!name.trim()}
              icon="add-circle-outline"
            />
          </>
        ) : (
          <>
            <AppText variant="label">{t('apartment.codePlaceholder')}</AppText>
            <Input
              label={t('apartment.codePlaceholder')}
              icon="key-outline"
              value={code}
              onChangeText={(v) => setCode(v.toUpperCase())}
              placeholder="K7P2QX"
              autoCapitalize="characters"
              maxLength={6}
              style={{ letterSpacing: 4 }}
            />
            <Button
              label={t('apartment.join')}
              onPress={run}
              busy={busy}
              disabled={code.length !== 6}
              icon="enter-outline"
            />
          </>
        )}
      </Card>
    </Screen>
  );
}
