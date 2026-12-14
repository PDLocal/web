import { faker } from '@faker-js/faker'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { getSessionExpirationDate } from '#app/utils/auth.server.ts'
import { prisma } from '#app/utils/db.server.ts'
import { MAX_ORGANIZED_GROUPS } from '#app/utils/group-create.server.ts'
import { MEMBERSHIP_STATUS } from '#app/utils/user.ts'
import { createUser } from '#tests/db-utils.ts'
import { KNOWN_POSTAL_CODES } from '#tests/mocks/mapbox.ts'
import { readEmail } from '#tests/mocks/utils.ts'
import { consoleError } from '#tests/setup/setup-test-env.ts'
import { BASE_URL, getSessionCookieHeader } from '#tests/utils.ts'
import { action, loader } from './index.server.ts'

const SF = KNOWN_POSTAL_CODES['US:94103']!
const MISSION = KNOWN_POSTAL_CODES['US:94110']!
const PITTSBURGH = KNOWN_POSTAL_CODES['US:15203']!

let notifyEmail: string
beforeEach(() => {
	notifyEmail = faker.internet.email().toLowerCase()
	process.env.GROUP_CREATED_NOTIFY_EMAIL = notifyEmail
})
afterEach(() => {
	delete process.env.GROUP_CREATED_NOTIFY_EMAIL
})

async function createLoggedInUser({ home }: { home?: boolean } = {}) {
	const user = await prisma.user.create({
		data: {
			...createUser(),
			...(home ? { postalCode: '94103', country: 'US', ...SF } : {}),
			// Every registered user has the "user" role, which may create groups.
			roles: { connect: { name: 'user' } },
		},
	})
	const session = await prisma.session.create({
		data: { userId: user.id, expirationDate: getSessionExpirationDate() },
	})
	return { user, cookie: await getSessionCookieHeader(session) }
}

function createGroup(
	name: string,
	location: { latitude: number; longitude: number },
) {
	return prisma.group.create({
		data: { name, postalCode: '94110', ...location },
	})
}

async function organize(userId: string, count: number) {
	for (let i = 0; i < count; i++) {
		await prisma.group.create({
			data: {
				name: `Organized ${i}`,
				postalCode: '15203',
				...PITTSBURGH,
				memberships: { create: { userId, isOrganizer: true } },
			},
		})
	}
}

async function post(
	fields: Record<string, string>,
	{ cookie, locale = 'en-US' }: { cookie?: string; locale?: string } = {},
) {
	const headers = new Headers({ 'accept-language': locale })
	if (cookie) headers.set('cookie', cookie)
	const request = new Request(`${BASE_URL}/groups/new`, {
		method: 'POST',
		headers,
		body: new URLSearchParams(fields),
	})
	const response = await action({ request, params: {}, context: {} } as any)
	// Errors come back as data({ ... }, { status }); redirects as Responses.
	if (response instanceof Response) return response
	return (
		'data' in (response as object) ? (response as any).data : response
	) as any
}

const validGroup = {
	intent: 'create',
	name: 'Mission Caregivers',
	description: 'For the people who care for someone with PD.',
	postalCode: '94103',
	country: 'US',
}

test('logged-out visitors are sent to login', async () => {
	const request = new Request(`${BASE_URL}/groups/new`)
	await expect(
		loader({ request, params: {}, context: {} } as any),
	).rejects.toMatchObject({ status: 302 })
	await expect(post(validGroup)).rejects.toMatchObject({ status: 302 })
})

test('users without the "user" role get a 403', async () => {
	const user = await prisma.user.create({ data: createUser() })
	const session = await prisma.session.create({
		data: { userId: user.id, expirationDate: getSessionExpirationDate() },
	})
	const cookie = await getSessionCookieHeader(session)
	await expect(post(validGroup, { cookie })).rejects.toMatchObject({
		init: { status: 403 },
	})
})

test('a plain visit to /groups/new goes to /discover', async () => {
	const { cookie } = await createLoggedInUser()
	const visit = (headers: Record<string, string>) =>
		loader({
			request: new Request(`${BASE_URL}/groups/new`, {
				headers: { cookie, ...headers },
			}),
			params: {},
			context: {},
		} as any)

	const response = await visit({ 'sec-fetch-mode': 'navigate' }).catch(
		(thrown: unknown) => thrown,
	)
	expect(response).toBeInstanceOf(Response)
	expect((response as Response).headers.get('location')).toBe('/discover')

	// A form post without JavaScript, and React Router reloading data after a
	// post, both stay on the page.
	await expect(
		visit({
			'sec-fetch-mode': 'navigate',
			'content-type': 'application/x-www-form-urlencoded',
		}),
	).resolves.toBeNull()
	await expect(visit({ 'sec-fetch-mode': 'cors' })).resolves.toBeNull()
})

test('starting from a zip code search shows the groups nearby', async () => {
	const { cookie } = await createLoggedInUser()
	const near = await createGroup('Mission Movers', MISSION)
	await createGroup('Pittsburgh', PITTSBURGH)

	const body = await post(
		{ intent: 'start', from: 'code', code: '94103' },
		{ cookie },
	)
	expect(body.step).toBe('nearby')
	expect(body.place).toEqual({ postalCode: '94103', country: 'US' })
	expect(body.within).toBe('20 miles')
	expect(body.groups.map((g: { id: string }) => g.id)).toEqual([near.id])
})

test('with no groups nearby, it goes straight to the form', async () => {
	const { cookie } = await createLoggedInUser({ home: true })
	await createGroup('Pittsburgh', PITTSBURGH)

	const body = await post({ intent: 'start', from: 'home' }, { cookie })
	expect(body).toMatchObject({
		step: 'form',
		place: { postalCode: '94103', country: 'US' },
	})
})

test('current location is turned into a zip code for the form', async () => {
	const { cookie } = await createLoggedInUser()
	const body = await post(
		{
			intent: 'start',
			from: 'current',
			latitude: '37.77',
			longitude: '-122.41',
		},
		{ cookie },
	)
	expect(body).toMatchObject({
		step: 'form',
		place: { postalCode: '94103', country: 'US' },
	})
})

test('"Start a new group anyway" shows the form with the code', async () => {
	const { cookie } = await createLoggedInUser()
	const body = await post(
		{ intent: 'show-form', postalCode: 'm5v3l9', country: 'CA' },
		{ cookie },
	)
	expect(body).toMatchObject({
		step: 'form',
		place: { postalCode: 'M5V 3L9', country: 'CA' },
	})
})

test('creating a group makes the user its organizer and emails the owner', async () => {
	const { user, cookie } = await createLoggedInUser()
	const response = await post(validGroup, { cookie })

	expect(response).toBeInstanceOf(Response)
	const location = (response as Response).headers.get('location')
	expect(location).toMatch(/^\/groups\/\w+$/)

	const group = await prisma.group.findUniqueOrThrow({
		where: { id: location!.split('/').pop() },
		include: { memberships: true },
	})
	expect(group).toMatchObject({
		name: 'Mission Caregivers',
		postalCode: '94103',
		country: 'US',
		latitude: SF.latitude,
		longitude: SF.longitude,
		radius: 25,
	})
	expect(group.memberships).toEqual([
		expect.objectContaining({
			userId: user.id,
			isOrganizer: true,
			status: MEMBERSHIP_STATUS.approved,
		}),
	])
	const roles = await prisma.role.findMany({
		where: { users: { some: { id: user.id } } },
		select: { name: true },
	})
	expect(roles.map((r) => r.name).sort()).toEqual(['organizer', 'user'])

	const email = await readEmail(notifyEmail)
	expect(email?.subject).toBe('New group: Mission Caregivers')
	expect(email?.text).toContain(user.email)
})

test('a failed email still creates the group', async () => {
	delete process.env.GROUP_CREATED_NOTIFY_EMAIL
	consoleError.mockImplementation(() => {})
	const { cookie } = await createLoggedInUser()
	const response = await post(validGroup, { cookie })
	expect(response).toBeInstanceOf(Response)
	expect(await prisma.group.count()).toBe(1)
	expect(consoleError).toHaveBeenCalledOnce()
})

test('the same name nearby is a form error, ignoring case and spaces', async () => {
	const { cookie } = await createLoggedInUser()
	await createGroup('Mission Caregivers', MISSION)

	const body = await post(
		{ ...validGroup, name: '  mission   CAREGIVERS ' },
		{ cookie },
	)
	expect(body.step).toBe('form')
	expect(body.result.error.name[0]).toMatch(
		/already a group called “Mission Caregivers” within 20 miles/,
	)
	expect(await prisma.group.count()).toBe(1)
})

test('the same name far away is fine', async () => {
	const { cookie } = await createLoggedInUser()
	await createGroup('Mission Caregivers', PITTSBURGH)
	const response = await post(validGroup, { cookie })
	expect(response).toBeInstanceOf(Response)
	expect(await prisma.group.count()).toBe(2)
})

test('an unknown zip code is a form error', async () => {
	const { cookie } = await createLoggedInUser()
	const body = await post({ ...validGroup, postalCode: '00000' }, { cookie })
	expect(body.result.error.postalCode[0]).toMatch(/couldn't find 00000/)
	expect(await prisma.group.count()).toBe(0)
})

test(`a user who organizes ${MAX_ORGANIZED_GROUPS} groups can't start another`, async () => {
	const { user, cookie } = await createLoggedInUser()
	await organize(user.id, MAX_ORGANIZED_GROUPS - 1)

	// One below the limit: allowed.
	const allowed = await post(validGroup, { cookie })
	expect(allowed).toBeInstanceOf(Response)

	// At the limit: every step says so, even a hand-made POST.
	for (const fields of [
		{ ...validGroup, name: 'One too many' } as Record<string, string>,
		{ intent: 'start', from: 'code', code: '94103' },
	]) {
		const body = await post(fields, { cookie })
		expect(body).toEqual({ step: 'limit', max: MAX_ORGANIZED_GROUPS })
	}
	expect(
		await prisma.groupMembership.count({
			where: { userId: user.id, isOrganizer: true },
		}),
	).toBe(MAX_ORGANIZED_GROUPS)
})

test('a missing name is a form error', async () => {
	const { cookie } = await createLoggedInUser()
	const body = await post({ ...validGroup, name: '' }, { cookie })
	expect(body.result.error.name).toBeDefined()
	expect(await prisma.group.count()).toBe(0)
})
