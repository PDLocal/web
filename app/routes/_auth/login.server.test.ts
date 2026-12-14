import { expect, test } from 'vitest'
import { twoFAVerificationType } from '#app/routes/settings/profile/two-factor/_layout.tsx'
import { getSessionExpirationDate } from '#app/utils/auth.server.ts'
import { prisma } from '#app/utils/db.server.ts'
import { generateTOTP } from '#app/utils/totp.server.ts'
import { MEMBERSHIP_STATUS, type MembershipStatus } from '#app/utils/user.ts'
import { createUser } from '#tests/db-utils.ts'
import { BASE_URL, convertSetCookieToCookie } from '#tests/utils.ts'
import { handleNewSession, handleVerification } from './login.server.ts'

function createSession() {
	return prisma.session.create({
		data: {
			expirationDate: getSessionExpirationDate(),
			user: { create: createUser() },
		},
	})
}

async function joinGroup(
	userId: string,
	membership: { status?: MembershipStatus; createdAt?: Date } = {},
) {
	const group = await prisma.group.create({
		data: {
			name: 'Test group',
			postalCode: '12345',
			memberships: { create: { userId, ...membership } },
		},
	})
	return group.id
}

async function logIn(
	session: Awaited<ReturnType<typeof createSession>>,
	redirectTo?: string,
) {
	return handleNewSession({
		request: new Request(`${BASE_URL}/login`),
		session,
		redirectTo,
		remember: false,
	})
}

test('a group member goes to their group page', async () => {
	const session = await createSession()
	const groupId = await joinGroup(session.userId)
	expect(await logIn(session)).toHaveRedirect(`/groups/${groupId}`)
})

test('a user with no group goes to the home page', async () => {
	const session = await createSession()
	expect(await logIn(session)).toHaveRedirect('/')
})

test.each([MEMBERSHIP_STATUS.pending, MEMBERSHIP_STATUS.denied])(
	'a user whose membership is %s goes to the home page',
	async (status) => {
		const session = await createSession()
		await joinGroup(session.userId, { status })
		expect(await logIn(session)).toHaveRedirect('/')
	},
)

test('a member of several groups goes to the approved one they joined first', async () => {
	const session = await createSession()
	const { userId } = session
	await joinGroup(userId, { createdAt: new Date('2026-03-01') })
	const first = await joinGroup(userId, { createdAt: new Date('2026-02-01') })
	await joinGroup(userId, {
		createdAt: new Date('2026-01-01'),
		status: MEMBERSHIP_STATUS.pending,
	})
	expect(await logIn(session)).toHaveRedirect(`/groups/${first}`)
})

test('a page the member was headed to wins over their group page', async () => {
	const session = await createSession()
	await joinGroup(session.userId)
	expect(await logIn(session, '/settings/profile')).toHaveRedirect(
		'/settings/profile',
	)
})

test('an unsafe redirectTo falls back to the group page', async () => {
	const session = await createSession()
	const groupId = await joinGroup(session.userId)
	expect(await logIn(session, 'https://example.com')).toHaveRedirect(
		`/groups/${groupId}`,
	)
})

test('a group member with 2FA goes to their group page after verifying', async () => {
	const session = await createSession()
	const groupId = await joinGroup(session.userId)
	const { otp, ...config } = await generateTOTP()
	await prisma.verification.create({
		data: { type: twoFAVerificationType, target: session.userId, ...config },
	})

	const loginResponse = await logIn(session)
	expect(loginResponse.headers.get('location')).toMatch(/^\/verify\?/)

	const value = {
		code: otp,
		type: twoFAVerificationType,
		target: session.userId,
	}
	const response = await handleVerification({
		request: new Request(`${BASE_URL}/verify`, {
			headers: {
				cookie: loginResponse.headers
					.getSetCookie()
					.map((c) => convertSetCookieToCookie(c))
					.join('; '),
			},
		}),
		body: new URLSearchParams(value),
		submission: { status: 'success', value } as any,
	})
	expect(response).toHaveRedirect(`/groups/${groupId}`)
})
