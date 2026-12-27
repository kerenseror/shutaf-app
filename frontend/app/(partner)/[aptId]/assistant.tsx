import { AppText } from '@/components/AppText';
import { Button, ErrorBox, Input } from '@/components/ui';
import { ChatMessage, MAX_MESSAGE_CHARS, normalizeQuestion } from '@/domain/assistant';
import type { BasicReply, BasicScreen } from '@/domain/basicAssistant';
import { askAssistant, AssistantError, assistantConfigured } from '@/lib/assistant';
import { askBasicAssistant, BasicAssistantError } from '@/lib/basicAssistant';
import { useSession } from '@/lib/session';
import { colors, MIN_TOUCH, radius, shadow, space } from '@/lib/theme';
import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

// US-28 – US-30: the apartment's assistant (questions only in this version). Two modes:
// - basic (default, free): EXPO_PUBLIC_AI_ASSISTANT is not "on". Keyword intents answered locally
//   from the apartment's data under the user's RLS (src/lib/basicAssistant.ts). No AI calls.
// - AI: EXPO_PUBLIC_AI_ASSISTANT=on. Calls the backend, POST /api/assistant (src/lib/assistant.ts).
// The conversation lives in memory for this screen only; nothing is stored. Actions (add item,
// open request, mark payment with confirmation) and AI shopping classification (US-17/18) are follow-ups.

type Bubble = ChatMessage & Pick<BasicReply, 'screen' | 'suggestions'> & { id: number };

/** A translation key, and whether "retry" makes sense. */
type ErrorState = { key: string; retry: boolean };

const STARTERS = [
  'assistant.starter1',
  'assistant.starter2',
  'assistant.starter3',
  'assistant.starter4',
  'assistant.starter5',
] as const;

export default function Assistant() {
  const { aptId } = useLocalSearchParams<{ aptId: string }>();
  const { t, i18n } = useTranslation();
  const { session } = useSession();
  const me = session?.user.id ?? '';
  const aiMode = assistantConfigured();
  const [messages, setMessages] = useState<Bubble[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorState | null>(null);
  const nextId = useRef(1);
  const scrollRef = useRef<ScrollView>(null);
  // Ignore an answer that arrives after "New chat" (or after leaving and coming back).
  const generation = useRef(0);

  useEffect(() => {
    // A new apartment = a new conversation.
    generation.current += 1;
    setMessages([]);
    setError(null);
    setBusy(false);
  }, [aptId]);

  const request = useCallback(
    async (history: Bubble[]) => {
      const gen = generation.current;
      setBusy(true);
      setError(null);
      try {
        let reply: BasicReply;
        if (aiMode) {
          reply = { text: await askAssistant(aptId, history) };
        } else {
          const question = history[history.length - 1]?.content ?? '';
          reply = await askBasicAssistant(aptId, me, question, t, i18n.language);
        }
        if (gen !== generation.current) return;
        setMessages((m) => [
          ...m,
          { id: nextId.current++, role: 'assistant', content: reply.text, screen: reply.screen, suggestions: reply.suggestions },
        ]);
        // The live region for new replies: iOS has no accessibilityLiveRegion, so announce explicitly
        // (works on both platforms; the bubble itself has no live region, so it isn't read twice).
        AccessibilityInfo.announceForAccessibility(t('assistant.assistantSaid', { text: reply.text }));
      } catch (e) {
        if (gen !== generation.current) return;
        if (e instanceof BasicAssistantError) setError({ key: e.key, retry: true });
        else setError({ key: `assistant.errors.${e instanceof AssistantError ? e.kind : 'unavailable'}`, retry: true });
      } finally {
        if (gen === generation.current) setBusy(false);
      }
    },
    [aptId, t, aiMode, me, i18n.language],
  );

  const send = (text: string) => {
    if (busy) return;
    const q = normalizeQuestion(text);
    if ('problem' in q) {
      if (q.problem === 'tooLong') setError({ key: 'assistant.tooLong', retry: false });
      return;
    }
    const history: Bubble[] = [...messages, { id: nextId.current++, role: 'user', content: q.text }];
    setMessages(history);
    setDraft('');
    void request(history);
  };

  // Retry re-sends the conversation as it is: its last message is the unanswered question.
  const retry = () => {
    if (messages.length && messages[messages.length - 1].role === 'user') void request(messages);
    else setError(null);
  };

  const newChat = () => {
    generation.current += 1;
    setMessages([]);
    setError(null);
    setBusy(false);
    setDraft('');
  };

  const canRetry = error !== null && error.retry && messages[messages.length - 1]?.role === 'user';

  const openScreen = (screen: BasicScreen) =>
    screen === 'home'
      ? router.push({ pathname: '/(partner)/[aptId]', params: { aptId } })
      : router.push({ pathname: `/(partner)/[aptId]/${screen}`, params: { aptId } });

  const starters = <Starters onPick={send} busy={busy} />;

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}
    >
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
      >
        {messages.length === 0 && (
          <View style={styles.intro}>
            <View style={styles.introIcon}>
              <Ionicons name="sparkles" size={28} color={colors.brand} />
            </View>
            {!aiMode && (
              <AppText variant="title" center>
                {t('assistant.basic.title')}
              </AppText>
            )}
            <AppText variant="body" color={colors.textMuted} center>
              {t(aiMode ? 'assistant.intro' : 'assistant.basic.intro')}
            </AppText>
            <AppText variant="label" center>
              {t('assistant.startersTitle')}
            </AppText>
            {starters}
          </View>
        )}

        {messages.map((m) => (
          <View key={m.id} style={{ gap: space.sm }}>
            <MessageBubble message={m} />
            {m.role === 'assistant' && m.screen && (
              <View style={styles.theirsWrap}>
                <Button
                  label={t('assistant.basic.openScreen', { screen: t(`assistant.basic.screens.${m.screen}`) })}
                  hint={t('assistant.basic.openScreenHint')}
                  kind="secondary"
                  size="sm"
                  icon="open-outline"
                  onPress={() => openScreen(m.screen!)}
                />
              </View>
            )}
            {m.role === 'assistant' && m.suggestions && m.id === messages[messages.length - 1]?.id && starters}
          </View>
        ))}

        {busy && (
          <View
            style={[styles.bubble, styles.theirs, styles.typing]}
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={t('assistant.typing')}
            accessibilityLiveRegion="polite"
          >
            <ActivityIndicator size="small" color={colors.brand} />
            <AppText variant="caption" color={colors.textMuted}>
              {t('assistant.typing')}
            </AppText>
          </View>
        )}

        {error && (
          <View style={{ gap: space.sm }}>
            <ErrorBox message={t(error.key, { max: MAX_MESSAGE_CHARS })} />
            {canRetry && <Button label={t('common.retry')} kind="secondary" size="sm" icon="refresh" onPress={retry} />}
          </View>
        )}

        {messages.length > 0 && !busy && (
          <Button label={t('assistant.newChat')} hint={t('assistant.newChatHint')} kind="ghost" size="sm" onPress={newChat} />
        )}
      </ScrollView>

      <View style={styles.composer}>
        <AppText variant="caption" color={colors.textMuted}>
          {t(aiMode ? 'assistant.disclaimer' : 'assistant.basic.disclaimer')}
        </AppText>
        <View style={styles.inputRow}>
          <View style={{ flex: 1 }}>
            <Input
              label={t('assistant.inputLabel')}
              placeholder={t('assistant.inputPlaceholder')}
              value={draft}
              onChangeText={(v) => {
                setDraft(v);
                if (error?.key === 'assistant.tooLong') setError(null);
              }}
              multiline
              maxLength={MAX_MESSAGE_CHARS}
              returnKeyType="send"
              submitBehavior="submit"
              onSubmitEditing={() => send(draft)}
              style={styles.input}
            />
          </View>
          <Button
            label={t('assistant.send')}
            hint={t('assistant.sendHint')}
            icon="send"
            size="sm"
            busy={busy}
            disabled={!draft.trim()}
            onPress={() => send(draft)}
          />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function Starters({ onPick, busy }: { onPick: (text: string) => void; busy: boolean }) {
  const { t } = useTranslation();
  return (
    <View style={styles.starters}>
      {STARTERS.map((key) => (
        <Pressable
          key={key}
          onPress={() => onPick(t(key))}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={t(key)}
          accessibilityHint={t('assistant.sendHint')}
          accessibilityState={{ disabled: busy }}
          style={({ pressed }) => [styles.starter, pressed && styles.pressed]}
        >
          <Ionicons name="chatbubble-ellipses-outline" size={16} color={colors.brandDark} />
          <AppText variant="label" color={colors.brandDark}>
            {t(key)}
          </AppText>
        </Pressable>
      ))}
    </View>
  );
}

function MessageBubble({ message }: { message: ChatMessage }) {
  const { t } = useTranslation();
  const mine = message.role === 'user';
  // Who said it is spoken and shown as text (a name above the bubble), not only by color and side.
  return (
    <View
      style={[styles.bubbleWrap, mine ? styles.mineWrap : styles.theirsWrap]}
      accessible
      accessibilityLabel={t(mine ? 'assistant.youSaid' : 'assistant.assistantSaid', { text: message.content })}
    >
      <AppText variant="caption" color={colors.textMuted}>
        {t(mine ? 'assistant.you' : 'assistant.assistantName')}
      </AppText>
      <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
        <AppText variant="body" color={mine ? colors.onBrand : colors.text} selectable>
          {message.content}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  list: { padding: space.lg, gap: space.md, flexGrow: 1 },
  intro: { alignItems: 'center', gap: space.md, paddingVertical: space.xl },
  introIcon: {
    width: 64,
    height: 64,
    borderRadius: 22,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  starters: { gap: space.sm, alignSelf: 'stretch' },
  starter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: MIN_TOUCH,
    paddingHorizontal: space.lg,
    borderRadius: radius.button,
    backgroundColor: colors.brandSoft,
  },
  pressed: { opacity: 0.85 },
  // flex-start / flex-end follow the layout direction, so "mine" is on the trailing side in RTL and LTR.
  bubbleWrap: { maxWidth: '85%', gap: 2 },
  mineWrap: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  theirsWrap: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  bubble: { borderRadius: 18, paddingHorizontal: space.md, paddingVertical: space.sm },
  mine: { backgroundColor: colors.brand, borderBottomEndRadius: 4 },
  theirs: { backgroundColor: colors.card, borderBottomStartRadius: 4, ...shadow },
  typing: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: space.sm },
  composer: {
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    paddingBottom: space.md,
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  input: { maxHeight: 120 },
});
