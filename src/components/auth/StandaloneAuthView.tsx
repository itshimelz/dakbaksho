'use client';

import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { AuthGateCard } from '@/components/profile/AuthGateCard';
import { signIn, signUp } from '@/lib/auth-client';
import { usePostalLocation } from '@/lib/location/use-postal-location';
import { clearDeskSyncEtags } from '@/lib/queries/use-desk-queries';
import { broadcastAuthEvent, sanitizeRedirectPath } from '@/lib/security/session-sync';

export function StandaloneAuthView({
  mode,
  nextPath,
}: {
  mode: 'login' | 'signup';
  nextPath: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const postalLocation = usePostalLocation();
  const safeNext = sanitizeRedirectPath(nextPath, '/profile');

  function completeAuthRedirect() {
    clearDeskSyncEtags();
    queryClient.clear();
    broadcastAuthEvent('SIGNED_IN');
    router.replace(safeNext);
    router.refresh();
  }

  return (
    <AuthGateCard
      initialMode={mode}
      onModeChange={(nextMode) => {
        if (typeof window === 'undefined') return;
        const targetPath = nextMode === 'signup' ? '/signup' : '/login';
        const qs = safeNext && safeNext !== '/profile' ? `?next=${encodeURIComponent(safeNext)}` : '';
        window.history.replaceState(null, '', `${targetPath}${qs}`);
      }}
      postalLocation={postalLocation}
      onSignIn={async (email, password) => {
        try {
          const res = await signIn.email({ email, password });
          if (res?.error) {
            return res.error.message || 'Invalid email or password.';
          }
          completeAuthRedirect();
          return null;
        } catch {
          return 'Unable to reach sign-in server right now.';
        }
      }}
      onSignUp={async (data) => {
        try {
          const extraHeaders: Record<string, string> = {};
          if (data.honeypot) extraHeaders['x-postal-hp'] = data.honeypot;
          if (data.challengeToken) extraHeaders['x-postal-challenge'] = data.challengeToken;
          if (data.challengeSolution) extraHeaders['x-postal-solution'] = data.challengeSolution;
          if (data.turnstileToken) extraHeaders['x-turnstile-token'] = data.turnstileToken;

          const res = await signUp.email(
            {
              email: data.email,
              password: data.password,
              name: data.name,
              homeCitySlug: data.homeCity,
              callbackURL: '/verify-email',
            } as Parameters<typeof signUp.email>[0],
            {
              headers: extraHeaders,
            }
          );
          if (res?.error) {
            return res.error.message || 'Could not create account.';
          }
          completeAuthRedirect();
          return null;
        } catch {
          return 'Unable to reach registration server right now.';
        }
      }}
    />
  );
}
