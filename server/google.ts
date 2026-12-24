// Sign in with Google: the OpenID Connect authorization code flow with PKCE.
import { sha256, unb64url } from './crypto';
import type { GoogleProfile } from './accounts';

export async function authorizeUrl(o: { clientId: string; redirectUri: string; state: string; verifier: string }): Promise<string> {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: o.clientId,
    redirect_uri: o.redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state: o.state,
    code_challenge: await sha256(o.verifier),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  }).toString();
  return url.toString();
}

export async function exchangeCode(o: { clientId: string; clientSecret: string; redirectUri: string; code: string; verifier: string }): Promise<GoogleProfile> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: o.clientId,
      client_secret: o.clientSecret,
      redirect_uri: o.redirectUri,
      code: o.code,
      code_verifier: o.verifier,
      grant_type: 'authorization_code',
    }).toString(),
  });
  const json = await res.json<{ id_token?: string; error?: string }>();
  if (!res.ok || !json.id_token) throw new Error(`Google refused the sign-in: ${json.error ?? res.status}`);
  // The token came straight from Google over TLS, so OpenID Connect lets us
  // rely on that instead of checking the signature. The claims still matter.
  const claims = JSON.parse(new TextDecoder().decode(unb64url(json.id_token.split('.')[1])));
  const issuer = claims.iss === 'https://accounts.google.com' || claims.iss === 'accounts.google.com';
  if (!issuer || claims.aud !== o.clientId || claims.exp * 1000 < Date.now() || !claims.sub || !claims.email_verified)
    throw new Error('Google returned an identity this app cannot accept');
  return { sub: claims.sub, email: claims.email, name: claims.name ?? claims.email, picture: claims.picture ?? null };
}
