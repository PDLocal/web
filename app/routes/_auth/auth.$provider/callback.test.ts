import { invariant } from '@epic-web/invariant'
import { faker } from '@faker-js/faker'
import { SetCookie } from '@mjackson/headers'
import { http } from 'msw'
import { type AppLoadContext } from 'react-router'
import { afterEach, expect, test } from 'vitest'
import { twoFAVerificationType } from '#app/routes/settings/profile/two-factor/_layout.tsx'
import { getSessionExpirationDate, sessionKey } from '#app/utils/auth.server.ts'
import { GOOGLE_PROVIDER_NAME } from '#app/utils/connections.tsx'
import { prisma } from '#app/utils/db.server.ts'
import {
	GOOGLE_STATE_COOKIE,
	createStateCookieValue,
} from '#app/utils/providers/google.server.ts'
import { authSessionStorage } from '#app/utils/session.server.ts'
import { generateTOTP } from '#app/utils/totp.server.ts'
import { verifySessionStorage } from '#app/utils/verification.server.ts'
import { createUser } from '#tests/db-utils.ts'
import { insertGoogleUser, deleteGoogleUsers } from '#tests/mocks/google.ts'
import { server } from '#tests/mocks/index.ts'
import { consoleError } from '#tests/setup/setup-test-env.ts'
import { BASE_URL, convertSetCookieToCookie } from '#tests/utils.ts'
import { prefilledProfileKey } from '../onboarding/$provider.tsx'
import { loader } from './callback.ts'

const ROUTE_PATH = '/auth/google/callback'
const PARAMS = { provider: 'google' }
const LOADER_ARGS_BASE = {
	params: PARAMS,
	context: {} as AppLoadContext,
	unstable_pattern: ROUTE_PATH,
}

afterEach(async () => {
	await deleteGoogleUsers()
})

test('a new user goes to onboarding', async () => {
	const request = await setupRequest()
	const response = await loader({
		request,
		...LOADER_ARGS_BASE,
	}).catch((e) => e)
	expect(response).toHaveRedirect('/onboarding/google')
})

test('when auth fails, send the user to login with a toast', async () => {
	consoleError.mockImplementation(() => {})
	server.use(
		http.post('https://oauth2.googleapis.com/token', async () => {
			return new Response(null, { status: 400 })
		}),
	)
	const request = await setupRequest()
	const response = await loader({
		request,
		...LOADER_ARGS_BASE,
	}).catch((e) => e)
	invariant(response instanceof Response, 'response should be a Response')
	expect(response).toHaveRedirect('/login')
	await expect(response).toSendToast(
		expect.objectContaining({
			title: 'Auth Failed',
			type: 'error',
		}),
	)
	expect(consoleError).toHaveBeenCalledTimes(1)
})

test('when a user is logged in, it creates the connection', async () => {
	const googleUser = await insertGoogleUser()
	const session = await setupUser()
	const request = await setupRequest({
		sessionId: session.id,
		code: googleUser.code,
	})
	const response = await loader({
		request,
		...LOADER_ARGS_BASE,
	})
	expect(response).toHaveRedirect('/settings/profile/connections')
	await expect(response).toSendToast(
		expect.objectContaining({
			title: 'Connected',
			type: 'success',
			description: expect.stringContaining(googleUser.profile.email),
		}),
	)
	const connection = await prisma.connection.findFirst({
		select: { id: true },
		where: {
			userId: session.userId,
			providerId: googleUser.profile.sub,
		},
	})
	expect(
		connection,
		'the connection was not created in the database',
	).toBeTruthy()
})

test(`when a user is logged in and has already connected, it doesn't do anything and just redirects the user back to the connections page`, async () => {
	const session = await setupUser()
	const googleUser = await insertGoogleUser()
	await prisma.connection.create({
		data: {
			providerName: GOOGLE_PROVIDER_NAME,
			userId: session.userId,
			providerId: googleUser.profile.sub,
		},
	})
	const request = await setupRequest({
		sessionId: session.id,
		code: googleUser.code,
	})
	const response = await loader({
		request,
		...LOADER_ARGS_BASE,
	})
	expect(response).toHaveRedirect('/settings/profile/connections')
	await expect(response).toSendToast(
		expect.objectContaining({
			title: 'Already Connected',
			description: expect.stringContaining(googleUser.profile.email),
		}),
	)
})

test('when a user exists with the same email, create connection and make session', async () => {
	const googleUser = await insertGoogleUser()
	const email = googleUser.profile.email.toLowerCase()
	const { userId } = await setupUser({ ...createUser(), email })
	const request = await setupRequest({ code: googleUser.code })
	const response = await loader({
		request,
		...LOADER_ARGS_BASE,
	})

	expect(response).toHaveRedirect('/')

	await expect(response).toSendToast(
		expect.objectContaining({
			type: 'message',
			description: expect.stringContaining(googleUser.profile.email),
		}),
	)

	const connection = await prisma.connection.findFirst({
		select: { id: true },
		where: {
			userId: userId,
			providerId: googleUser.profile.sub,
		},
	})
	expect(
		connection,
		'the connection was not created in the database',
	).toBeTruthy()

	await expect(response).toHaveSessionForUser(userId)
})

test('gives an error if the account is already connected to another user', async () => {
	const googleUser = await insertGoogleUser()
	await prisma.user.create({
		data: {
			...createUser(),
			connections: {
				create: {
					providerName: GOOGLE_PROVIDER_NAME,
					providerId: googleUser.profile.sub,
				},
			},
		},
	})
	const session = await setupUser()
	const request = await setupRequest({
		sessionId: session.id,
		code: googleUser.code,
	})
	const response = await loader({
		request,
		...LOADER_ARGS_BASE,
	})
	expect(response).toHaveRedirect('/settings/profile/connections')
	await expect(response).toSendToast(
		expect.objectContaining({
			title: 'Already Connected',
			description: expect.stringContaining(
				'already connected to another account',
			),
		}),
	)
})

test('if a user is not logged in, but the connection exists, make a session', async () => {
	const googleUser = await insertGoogleUser()
	const { userId } = await setupUser()
	await prisma.connection.create({
		data: {
			providerName: GOOGLE_PROVIDER_NAME,
			providerId: googleUser.profile.sub,
			userId,
		},
	})
	const request = await setupRequest({ code: googleUser.code })
	const response = await loader({
		request,
		...LOADER_ARGS_BASE,
	})
	expect(response).toHaveRedirect('/')
	await expect(response).toHaveSessionForUser(userId)
})

test('a group member who logs in goes to their group page', async () => {
	const googleUser = await insertGoogleUser()
	const { userId } = await setupUser()
	await prisma.connection.create({
		data: {
			providerName: GOOGLE_PROVIDER_NAME,
			providerId: googleUser.profile.sub,
			userId,
		},
	})
	const group = await prisma.group.create({
		data: {
			name: 'Test group',
			postalCode: '12345',
			memberships: { create: { userId } },
		},
	})
	const request = await setupRequest({ code: googleUser.code })
	const response = await loader({
		request,
		...LOADER_ARGS_BASE,
	})
	expect(response).toHaveRedirect(`/groups/${group.id}`)
	await expect(response).toHaveSessionForUser(userId)
})

test('if a user is not logged in, but the connection exists and they have enabled 2FA, send them to verify their 2FA and do not make a session', async () => {
	const googleUser = await insertGoogleUser()
	const { userId } = await setupUser()
	await prisma.connection.create({
		data: {
			providerName: GOOGLE_PROVIDER_NAME,
			providerId: googleUser.profile.sub,
			userId,
		},
	})
	const { otp: _otp, ...config } = await generateTOTP()
	await prisma.verification.create({
		data: {
			type: twoFAVerificationType,
			target: userId,
			...config,
		},
	})
	const request = await setupRequest({ code: googleUser.code })
	const response = await loader({
		request,
		...LOADER_ARGS_BASE,
	})
	const searchParams = new URLSearchParams({
		type: twoFAVerificationType,
		target: userId,
	})
	expect(response).toHaveRedirect(`/verify?${searchParams}`)
})

test('rejects a Google account whose email is not verified', async () => {
	consoleError.mockImplementation(() => {})
	const googleUser = await insertGoogleUser(undefined, {
		email_verified: false,
	})
	const request = await setupRequest({ code: googleUser.code })
	const response = await loader({
		request,
		...LOADER_ARGS_BASE,
	}).catch((e) => e)
	invariant(response instanceof Response, 'response should be a Response')
	expect(response).toHaveRedirect('/login')
	await expect(response).toSendToast(
		expect.objectContaining({ title: 'Auth Failed', type: 'error' }),
	)
	const user = await prisma.user.findUnique({
		where: { email: googleUser.profile.email.toLowerCase() },
	})
	expect(user).toBeNull()
})

test('a new user goes to onboarding with their Google name prefilled', async () => {
	const googleUser = await insertGoogleUser()
	const request = await setupRequest({ code: googleUser.code })
	const response = await loader({
		request,
		...LOADER_ARGS_BASE,
	}).catch((e) => e)
	invariant(response instanceof Response, 'response should be a Response')
	expect(response).toHaveRedirect('/onboarding/google')
	const verifySession = await verifySessionStorage.getSession(
		response.headers
			.getSetCookie()
			.map((c: string) => convertSetCookieToCookie(c))
			.join('; '),
	)
	expect(verifySession.get(prefilledProfileKey)).toMatchObject({
		firstName: googleUser.profile.given_name,
		lastName: googleUser.profile.family_name,
		email: googleUser.profile.email.toLowerCase(),
	})
})

async function setupRequest({
	sessionId,
	code = faker.string.uuid(),
}: { sessionId?: string; code?: string } = {}) {
	const url = new URL(ROUTE_PATH, BASE_URL)
	const state = faker.string.uuid()
	url.searchParams.set('state', state)
	url.searchParams.set('code', code)
	const authSession = await authSessionStorage.getSession()
	if (sessionId) authSession.set(sessionKey, sessionId)
	const setSessionCookieHeader =
		await authSessionStorage.commitSession(authSession)
	const authCookie = new SetCookie({
		name: GOOGLE_STATE_COOKIE,
		value: createStateCookieValue(state, faker.string.uuid()),
		path: '/',
		sameSite: 'Lax',
		httpOnly: true,
		maxAge: 60 * 10,
		secure: process.env.NODE_ENV === 'production' || undefined,
	})
	const request = new Request(url.toString(), {
		method: 'GET',
		headers: {
			cookie: [
				authCookie.toString(),
				convertSetCookieToCookie(setSessionCookieHeader),
			].join('; '),
		},
	})
	return request
}

async function setupUser(userData = createUser()) {
	const session = await prisma.session.create({
		data: {
			expirationDate: getSessionExpirationDate(),
			user: {
				create: {
					...userData,
				},
			},
		},
		select: {
			id: true,
			userId: true,
		},
	})

	return session
}
