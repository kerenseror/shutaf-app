import { normalizeEmail, parseAuthRedirect } from '@/domain';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import * as neon from './neonAuth';

// Email + password and Google sign-in on Neon Auth (decided 13.12; not Supabase).
// Setup and testing are described in docs/auth.md.

WebBrowser.maybeCompleteAuthSession();

/** Where Google sign-in comes back to: exp://<ip>:8081/--/auth-callback in Expo Go, shutaf://auth-callback in a build. */
export const authRedirectUrl = () => Linking.createURL('auth-callback');

export async function signInWithEmail(email: string, password: string) {
  return neon.signInEmail(normalizeEmail(email), password);
}

/** needsConfirmation=true if Neon Auth wants the email verified first (off by default). */
export async function signUpWithEmail(name: string, email: string, password: string) {
  const { error, signedIn } = await neon.signUpEmail(name.trim(), normalizeEmail(email), password);
  return { error, needsConfirmation: !error && !signedIn };
}

export const sendResetCode = (email: string) => neon.sendResetCode(normalizeEmail(email));

export const resetPassword = (email: string, code: string, password: string) =>
  neon.resetPasswordWithCode(normalizeEmail(email), code.trim(), password);

export const signOut = () => neon.signOut();

/** Turn the redirect URL (?neon_auth_session_verifier=… or ?error=…) into a session. */
export async function completeAuthFromUrl(url: string) {
  const { verifier, error } = parseAuthRedirect(url);
  if (error) return { error: { message: error } };
  if (!verifier) return { error: null };
  return neon.completeSocialSignIn(verifier);
}

/** Google sign-in in an in-app browser sheet. */
export async function signInWithGoogle() {
  const redirectTo = authRedirectUrl();
  const { url, error } = await neon.startSocialSignIn('google', redirectTo);
  if (error || !url) return { error: error ?? { message: 'No sign-in URL' } };

  const result = await WebBrowser.openAuthSessionAsync(url, redirectTo);
  if (result.type !== 'success') return { error: { code: 'cancelled', message: result.type } };
  return completeAuthFromUrl(result.url);
}
