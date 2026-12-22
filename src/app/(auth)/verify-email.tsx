import { useEffect, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import {
  AppState,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Screen } from '@/components/ui/screen';
import { useAuth } from '@/hooks/use-auth';
import { useAppTheme } from '@/hooks/use-app-theme';
import { getApiErrorMessage } from '@/services/api-client';
import {
  resendEmailVerification,
  verifyEmail,
  verifyEmailCode,
} from '@/services/auth.service';

export default function VerifyEmailScreen() {
  const { user, isLoading, refreshSession } = useAuth();
  const { colors } = useAppTheme();
  const params = useLocalSearchParams<{ token?: string | string[] }>();
  const linkToken = Array.isArray(params.token) ? params.token[0] ?? '' : params.token ?? '';
  const input = useRef<TextInput>(null);
  const busy = useRef(false);
  const [code, setCode] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [focused, setFocused] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [working, setWorking] = useState<'verify' | 'send' | 'link' | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    function update() {
      setSeconds(Math.max(0, Math.ceil((resendAt - Date.now()) / 1000)));
    }
    update();
    const timer = setInterval(update, 1000);
    const subscription = AppState.addEventListener('change', update);
    return () => { clearInterval(timer); subscription.remove(); };
  }, [resendAt]);

  async function confirm(useLink = false) {
    if (busy.current) return;
    if (!useLink && !/^\d{6}$/.test(code)) {
      setError('Enter the six-digit code from your latest email.');
      input.current?.focus();
      return;
    }
    busy.current = true;
    setWorking(useLink ? 'link' : 'verify');
    setError('');
    setMessage('');
    try {
      if (useLink) await verifyEmail(linkToken);
      else await verifyEmailCode(code);
      await refreshSession();
      setCode('');
      setMessage('Your email is verified.');
      setConfirmed(true);
    } catch (failure) {
      setError(getApiErrorMessage(failure));
    } finally {
      busy.current = false;
      setWorking(null);
    }
  }

  async function resend() {
    if (busy.current || Date.now() < resendAt) return;
    busy.current = true;
    setWorking('send');
    setError('');
    setMessage('');
    try {
      const result = await resendEmailVerification();
      if (result.alreadyVerified) {
        await refreshSession();
        router.replace('/edit-profile');
        return;
      }
      setCode('');
      setResendAt(Date.now() + (result.resendAfterSeconds ?? 60) * 1000);
      setMessage(result.message || 'A new code has been sent. Check your inbox and spam folder.');
      input.current?.focus();
    } catch (failure) {
      // Keep a short UI cooldown after rate limits or delivery errors.
      setResendAt(Date.now() + 60_000);
      setError(getApiErrorMessage(failure));
    } finally {
      busy.current = false;
      setWorking(null);
    }
  }

  const verified = confirmed || Boolean(user?.emailVerified);
  const canEnterCode = Boolean(user) && !verified;

  return (
    <Screen scrollable contentContainerStyle={styles.screen}>
      <View style={styles.content}>
        <View style={[styles.icon, { backgroundColor: colors.surfaceSecondary }]}>
          <Ionicons
            name={verified ? 'checkmark-circle-outline' : 'mail-outline'}
            size={32}
            color={colors.text}
          />
        </View>
        <View style={styles.heading}>
          <AppText variant="heading1" align="center">
            {verified ? 'Email verified' : 'Check your inbox'}
          </AppText>
          <AppText tone="secondary" align="center" style={styles.description}>
            {verified
              ? 'Your email address is confirmed. You can continue setting up your account.'
              : 'Enter the six-digit code sent to your email. It expires in 10 minutes.'}
          </AppText>
          {user?.email ? <AppText variant="label" align="center">{user.email}</AppText> : null}
        </View>

        {canEnterCode ? (
          <View style={styles.verification}>
            <Pressable
              onPress={() => input.current?.focus()}
              accessible={false}
              style={styles.codeControl}
            >
              <View style={styles.boxes} pointerEvents="none" accessible={false}>
                {Array.from({ length: 6 }, (_, index) => {
                  const active = focused && index === Math.min(code.length, 5);
                  return (
                    <View key={index} style={[
                      styles.box,
                      {
                        backgroundColor: colors.surfaceSecondary,
                        borderColor: error ? colors.error : active ? colors.text : colors.border,
                        borderWidth: active ? 2 : 1,
                      },
                    ]}>
                      <AppText style={styles.digit}>{code[index] || ''}</AppText>
                    </View>
                  );
                })}
              </View>
              <TextInput
                ref={input}
                value={code}
                onChangeText={value => {
                  setCode(value.replace(/\D/g, '').slice(0, 6));
                  setError('');
                }}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete="one-time-code"
                autoCorrect={false}
                autoCapitalize="none"
                caretHidden
                editable={!working}
                accessibilityLabel="Six-digit email verification code"
                accessibilityHint="Enter or paste all six digits from your email"
                style={styles.codeInput}
              />
            </Pressable>
            <AppText variant="caption" tone="muted" align="center">
              You can paste the entire code into the boxes.
            </AppText>
          </View>
        ) : null}

        {error ? <AppText tone="error" align="center" accessibilityRole="alert">{error}</AppText> : null}
        {message ? <AppText tone="success" align="center" accessibilityLiveRegion="polite">{message}</AppText> : null}

        <View style={styles.actions}>
          {verified ? (
            <AppButton title="Continue" onPress={() => router.replace(user ? '/edit-profile' : '/login')} />
          ) : canEnterCode ? (
            <>
              <AppButton
                title="Verify email"
                loading={working === 'verify'}
                disabled={Boolean(working) || code.length !== 6}
                onPress={() => { void confirm(); }}
              />
              <AppButton
                title={seconds ? `Resend code in ${seconds}s` : 'Resend code'}
                variant="ghost"
                loading={working === 'send'}
                disabled={Boolean(working) || seconds > 0}
                onPress={() => { void resend(); }}
              />
              <AppText variant="caption" tone="muted" align="center">
                No code yet? Check spam, then request a new one. Older emails may contain a verification link instead.
              </AppText>
            </>
          ) : (
            <AppButton
              title={isLoading ? 'Loading your account…' : 'Sign in to request a code'}
              disabled={isLoading || Boolean(working)}
              onPress={() => router.replace('/login')}
            />
          )}
          {!verified && linkToken ? (
            <AppButton
              title="Confirm verification from email link"
              variant="outline"
              loading={working === 'link'}
              disabled={Boolean(working)}
              onPress={() => { void confirm(true); }}
            />
          ) : null}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, justifyContent: 'center', paddingVertical: 32 },
  content: { width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 20, gap: 24 },
  icon: { width: 72, height: 72, borderRadius: 24, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  heading: { gap: 12 },
  description: { lineHeight: 23 },
  verification: { gap: 12 },
  codeControl: { position: 'relative', minHeight: 60 },
  boxes: { flexDirection: 'row', gap: 8 },
  box: { flex: 1, minWidth: 0, height: 58, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  digit: { fontSize: 25, fontFamily: 'ReoSans-Bold' },
  codeInput: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, opacity: 0.02, fontSize: 24, color: 'transparent', backgroundColor: 'transparent' },
  actions: { gap: 10 },
});
