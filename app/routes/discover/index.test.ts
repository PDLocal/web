import { expect, test } from 'vitest'
import { getSessionExpirationDate } from '#app/utils/auth.server.ts'
import { prisma } from '#app/utils/db.server.ts'
import { MEMBERSHIP_STATUS } from '#app/utils/user.ts'
import { createUser } from '#tests/db-utils.ts'
import { KNOWN_POSTAL_CODES } from '#tests/mocks/mapbox.ts'
import { BASE_URL, getSessionCookieHeader } from '#tests/utils.ts'
import { action, loader } from './index.server.ts'

const SF = KNOWN_POSTAL_CODES['US:94103']!
const TORONTO = KNOWN_POSTAL_CODES['CA:M5V 3L9']!

async function createLoggedInUser(location?: {
	latitude: number
	longitude: number
}) {
	const user = await prisma.user.create({
		data: {
			...createUser(),
			...(location ? { postalCode: '94103', country: 'US', ...location } : {}),
		},
	})
	const session = await prisma.session.create({
		data: { userId: user.id, expirationDate: getSessionExpirationDate() },
	})
	return { userId: user.id, cookie: await getSessionCookieHeader(session) }
}

function createGroup(
	name: string,
	location: { latitude: number; longitude: number },
) {
	return prisma.group.create({
		data: { name, postalCode: '00000', ...location },
	})
}

function post(
	fields: Record<string, string>,
	{ cookie, locale = 'en-US' }: { cookie?: string; locale?: string } = {},
) {
	const headers = new Headers({ 'accept-language': locale })
	if (cookie) headers.set('cookie', cookie)
	const request = new Request(`${BASE_URL}/discover`, {
		method: 'POST',
		headers,
		body: new URLSearchParams(fields),
	})
	return action({ request, params: {}, context: {} } as any)
}

async function search(
	fields: Record<string, string>,
	cookie: string,
	locale?: string,
) {
	const response = await post(
		{ intent: 'search', ...fields },
		{ cookie, locale },
	)
	// Errors come back as data({ ... }, { status }); successes as plain objects.
	const body =
		'data' in (response as object) ? (response as any).data : response
	return body as {
		result: { status?: string; error?: Record<string, string[]> }
		search: null | {
			near: string
			groups: Array<{ id: string; distanceKm: number; memberCount: number }>
			widerRadius: number | null
		}
	}
}

test('logged-out visitors are sent to login', async () => {
	const request = new Request(`${BASE_URL}/discover`)
	await expect(
		loader({ request, params: {}, context: {} } as any),
	).rejects.toMatchObject({ status: 302 })
})

test('search by zip code finds nearby groups', async () => {
	const { cookie } = await createLoggedInUser()
	const near = await createGroup('Near', SF)
	await createGroup('Far', TORONTO)

	const body = await search(
		{ from: 'code', code: '94103', radius: '10' },
		cookie,
	)
	expect(body.search?.near).toBe('94103')
	expect(body.search?.groups.map((g) => g.id)).toEqual([near.id])
	expect(body.search?.widerRadius).toBe(20)
})

test('the country comes from the code, and km come from the locale', async () => {
	const { cookie } = await createLoggedInUser()
	const toronto = await createGroup('Toronto', TORONTO)

	const body = await search(
		{ from: 'code', code: 'm5v3l9', radius: '15' },
		cookie,
		'en-CA',
	)
	expect(body.search?.near).toBe('M5V 3L9')
	expect(body.search?.groups.map((g) => g.id)).toEqual([toronto.id])

	// 15 is a km choice, not a mile choice.
	const miles = await search(
		{ from: 'code', code: 'm5v3l9', radius: '15' },
		cookie,
	)
	expect(miles.search).toBeNull()
	expect(miles.result.error?.radius).toBeDefined()
})

test('an unknown or malformed code is explained', async () => {
	const { cookie } = await createLoggedInUser()
	const unknown = await search(
		{ from: 'code', code: '00000', radius: '10' },
		cookie,
	)
	expect(unknown.result.error?.code?.[0]).toMatch(/couldn't find 00000/i)

	const malformed = await search(
		{ from: 'code', code: 'hello', radius: '10' },
		cookie,
	)
	expect(malformed.result.error?.code?.[0]).toMatch(/94103/)
})

test('search from home uses the saved coordinates', async () => {
	const { cookie } = await createLoggedInUser(SF)
	const near = await createGroup('Near', SF)

	const body = await search({ from: 'home', radius: '5' }, cookie)
	expect(body.search?.near).toBe('your home')
	expect(body.search?.groups.map((g) => g.id)).toEqual([near.id])
})

test('search from home without a saved location asks for one', async () => {
	const { cookie } = await createLoggedInUser()
	const body = await search({ from: 'home', radius: '5' }, cookie)
	expect(body.search).toBeNull()
	expect(body.result.error?.from?.[0]).toMatch(/add your location/i)
})

test('search from current location uses the coordinates sent', async () => {
	const { cookie } = await createLoggedInUser()
	const toronto = await createGroup('Toronto', TORONTO)

	const body = await search(
		{ from: 'current', latitude: '43.65', longitude: '-79.38', radius: '5' },
		cookie,
	)
	expect(body.search?.near).toBe('your current location')
	expect(body.search?.groups.map((g) => g.id)).toEqual([toronto.id])

	const missing = await search({ from: 'current', radius: '5' }, cookie)
	expect(missing.result.error?.from).toBeDefined()
})

test('joining adds an approved membership and goes to the group page', async () => {
	const { userId, cookie } = await createLoggedInUser()
	const group = await createGroup('Near', SF)

	const response = (await post(
		{ intent: 'join', groupId: group.id },
		{ cookie },
	)) as Response
	expect(response.status).toBe(302)
	expect(response.headers.get('location')).toBe(`/groups/${group.id}`)

	const membership = await prisma.groupMembership.findUniqueOrThrow({
		where: { userId_groupId: { userId, groupId: group.id } },
	})
	expect(membership).toMatchObject({
		status: MEMBERSHIP_STATUS.approved,
		isOrganizer: false,
	})
})

test('joining a group that does not exist is a 404', async () => {
	const { cookie } = await createLoggedInUser()
	await expect(
		post({ intent: 'join', groupId: 'nope' }, { cookie }),
	).rejects.toMatchObject({ status: 404 })
})

test('logged-out visitors cannot join', async () => {
	const group = await createGroup('Near', SF)
	await expect(
		post({ intent: 'join', groupId: group.id }),
	).rejects.toMatchObject({
		status: 302,
	})
	expect(
		await prisma.groupMembership.count({ where: { groupId: group.id } }),
	).toBe(0)
})
