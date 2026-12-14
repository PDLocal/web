import { expect, test } from 'vitest'
import { createUser } from '#tests/db-utils.ts'
import { BASE_URL, convertSetCookieToCookie } from '#tests/utils.ts'
import { getSessionExpirationDate, sessionKey } from './auth.server.ts'
import { prisma } from './db.server.ts'
import {
	requireGroupMember,
	requireGroupOrganizer,
} from './permissions.server.ts'
import { authSessionStorage } from './session.server.ts'
import { MEMBERSHIP_STATUS, type MembershipStatus } from './user.ts'

async function setup(
	membership?: { isOrganizer: boolean; status?: MembershipStatus } | null,
) {
	const user = await prisma.user.create({ data: createUser() })
	const group = await prisma.group.create({
		data: { name: 'Test group', postalCode: '12345' },
	})
	if (membership) {
		await prisma.groupMembership.create({
			data: { userId: user.id, groupId: group.id, ...membership },
		})
	}
	const session = await prisma.session.create({
		data: { userId: user.id, expirationDate: getSessionExpirationDate() },
	})
	const authSession = await authSessionStorage.getSession()
	authSession.set(sessionKey, session.id)
	const cookie = convertSetCookieToCookie(
		await authSessionStorage.commitSession(authSession),
	)
	const request = new Request(BASE_URL, { headers: { cookie } })
	return { userId: user.id, groupId: group.id, request }
}

async function getStatus(promise: Promise<unknown>) {
	try {
		await promise
		return 200
	} catch (error: any) {
		return error?.init?.status ?? error?.status
	}
}

test('a plain member passes requireGroupMember but not requireGroupOrganizer', async () => {
	const { userId, groupId, request } = await setup({ isOrganizer: false })

	const result = await requireGroupMember(request, groupId)
	expect(result.userId).toBe(userId)
	expect(result.membership.isOrganizer).toBe(false)

	expect(await getStatus(requireGroupOrganizer(request, groupId))).toBe(403)
})

test('an organizer passes both guards', async () => {
	const { groupId, request } = await setup({ isOrganizer: true })

	expect(await getStatus(requireGroupMember(request, groupId))).toBe(200)
	const result = await requireGroupOrganizer(request, groupId)
	expect(result.membership.isOrganizer).toBe(true)
})

test('pending and denied memberships do not count', async () => {
	for (const status of [MEMBERSHIP_STATUS.pending, MEMBERSHIP_STATUS.denied]) {
		const { groupId, request } = await setup({ isOrganizer: true, status })
		expect(await getStatus(requireGroupMember(request, groupId))).toBe(403)
		expect(await getStatus(requireGroupOrganizer(request, groupId))).toBe(403)
	}
})

test('a non-member is rejected', async () => {
	const { groupId, request } = await setup(null)
	expect(await getStatus(requireGroupMember(request, groupId))).toBe(403)
})
