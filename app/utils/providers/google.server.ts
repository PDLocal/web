import { SetCookie } from '@mjackson/headers'
import { createId as cuid } from '@paralleldrive/cuid2'
import { redirect } from 'react-router'
import { OAuth2Strategy } from 'remix-auth-oauth2'
import { z } from 'zod'
import { MOCK_CODE_GOOGLE, MOCK_CODE_GOOGLE_HEADER } from './constants.ts'
import { type AuthProvider, type ProviderUser } from './provider.ts'

export const GOOGLE_AUTHORIZATION_ENDPOINT =
	'https://accounts.google.com/o/oauth2/v2/auth'
export const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token'
export const GOOGLE_REVOCATION_ENDPOINT = 'https://oauth2.googleapis.com/revoke'
export const GOOGLE_USERINFO_ENDPOINT =
	'https://openidconnect.googleapis.com/v1/userinfo'

// The cookie that holds the OAuth state and PKCE code verifier between the
// redirect to Google and the callback.
export const GOOGLE_STATE_COOKIE = 'google'

const shouldMock =
	process.env.GOOGLE_CLIENT_ID?.startsWith('MOCK_') ||
	process.env.NODE_ENV === 'test'

// https://developers.google.com/identity/openid-connect/openid-connect#obtainuserinfo
const GoogleUserInfoSchema = z.object({
	sub: z.string(),
	email: z.string(),
	email_verified: z.boolean().optional(),
	name: z.string().optional(),
	given_name: z.string().optional(),
	family_name: z.string().optional(),
	picture: z.string().optional(),
})

export class GoogleProvider implements AuthProvider {
	getAuthStrategy() {
		if (
			!process.env.GOOGLE_CLIENT_ID ||
			!process.env.GOOGLE_CLIENT_SECRET ||
			!process.env.GOOGLE_REDIRECT_URI
		) {
			console.log(
				'Google OAuth strategy not available because environment variables are not set',
			)
			return null
		}
		return new OAuth2Strategy<ProviderUser>(
			{
				cookie: GOOGLE_STATE_COOKIE,
				clientId: process.env.GOOGLE_CLIENT_ID,
				clientSecret: process.env.GOOGLE_CLIENT_SECRET,
				redirectURI: process.env.GOOGLE_REDIRECT_URI,
				authorizationEndpoint: GOOGLE_AUTHORIZATION_ENDPOINT,
				tokenEndpoint: GOOGLE_TOKEN_ENDPOINT,
				tokenRevocationEndpoint: GOOGLE_REVOCATION_ENDPOINT,
				scopes: ['openid', 'email', 'profile'],
			},
			async ({ tokens }) => {
				const response = await fetch(GOOGLE_USERINFO_ENDPOINT, {
					headers: { Authorization: `Bearer ${tokens.accessToken()}` },
				})
				if (!response.ok) {
					throw new Error(
						`Google userinfo request failed with status ${response.status}`,
					)
				}
				const user = GoogleUserInfoSchema.parse(await response.json())

				// We link a Google account to an existing PD Local account with the
				// same email, so only trust emails Google has verified.
				if (!user.email_verified) {
					throw new Error('Google account email is not verified')
				}

				return {
					id: user.sub,
					email: user.email,
					name: user.name,
					firstName: user.given_name,
					lastName: user.family_name,
					imageUrl: user.picture,
				}
			},
		)
	}

	async resolveConnectionData() {
		// Google has no public profile we can look up by account id, and we
		// don't store anything about the Google account beyond its id.
		return {
			displayName: 'Google account',
			link: 'https://myaccount.google.com',
		} as const
	}

	async handleMockAction(request: Request) {
		if (!shouldMock) return

		const state = cuid()
		const codeVerifier = cuid()
		// allows us to inject a code when running e2e tests,
		// but falls back to a pre-defined 🐨 constant
		const code =
			request.headers.get(MOCK_CODE_GOOGLE_HEADER) || MOCK_CODE_GOOGLE
		const cookie = new SetCookie({
			name: GOOGLE_STATE_COOKIE,
			value: createStateCookieValue(state, codeVerifier),
			path: '/',
			sameSite: 'Lax',
			httpOnly: true,
			maxAge: 60 * 10,
			secure: process.env.NODE_ENV === 'production' || undefined,
		})
		const searchParams = new URLSearchParams({ code, state })
		throw redirect(`/auth/google/callback?${searchParams}`, {
			headers: { 'Set-Cookie': cookie.toString() },
		})
	}
}

/**
 * The value remix-auth-oauth2 stores in its state cookie: the current state,
 * plus the PKCE code verifier keyed by that state.
 */
export function createStateCookieValue(state: string, codeVerifier: string) {
	const params = new URLSearchParams()
	params.set('state', state)
	params.set(state, codeVerifier)
	return params.toString()
}
