import fs from 'node:fs/promises'
import path from 'node:path'
import { expect, test } from 'vitest'
import { getSessionExpirationDate } from '#app/utils/auth.server.ts'
import { prisma } from '#app/utils/db.server.ts'
import { MEMBERSHIP_STATUS } from '#app/utils/user.ts'
import { createUser } from '#tests/db-utils.ts'
import { KNOWN_POSTAL_CODES } from '#tests/mocks/mapbox.ts'
import { consoleError } from '#tests/setup/setup-test-env.ts'
import { BASE_URL, getSessionCookieHeader } from '#tests/utils.ts'
import { action, loader } from './index.server.ts'

const SF = KNOWN_POSTAL_CODES['US:94103']!
const MISSION = KNOWN_POSTAL_CODES['US:94110']!
const PITTSBURGH = KNOWN_POSTAL_CODES['US:15203']!

async function setUp({
	isOrganizer = true,
	status = MEMBERSHIP_STATUS.approved,
	image,
}: {
	isOrganizer?: boolean
	status?: string
	image?: { objectKey: string; altText?: string }
} = {}) {
	const user = await prisma.user.create({ data: createUser() })
	const session = await prisma.session.create({
		data: { userId: user.id, expirationDate: getSessionExpirationDate() },
	})
	const group = await prisma.group.create({
		data: {
			name: 'Mission Caregivers',
			description: 'Tuesdays',
			postalCode: '94110',
			country: 'US',
			...MISSION,
			memberships: { create: { userId: user.id, isOrganizer, status } },
			...(image ? { image: { create: image } } : {}),
		},
	})
	return { group, cookie: await getSessionCookieHeader(session) }
}

const validFields = {
	name: 'Mission Movers',
	description: 'Thursdays now',
	postalCode: '94110',
	country: 'US',
	radius: '25',
}

async function post(
	groupId: string,
	fields: Record<string, string | File>,
	cookie?: string,
	locale = 'en-US',
) {
	const body = new FormData()
	for (const [key, value] of Object.entries(fields)) body.set(key, value)
	const headers = new Headers({ 'accept-language': locale })
	if (cookie) headers.set('cookie', cookie)
	const request = new Request(`${BASE_URL}/groups/${groupId}/edit`, {
		method: 'POST',
		headers,
		body,
	})
	let response: unknown
	try {
		response = await action({
			request,
			params: { groupId },
			context: {},
		} as any)
	} catch (thrown) {
		// A permission check throws data(…, { status: 403 }); keep it whole.
		return thrown as any
	}
	if (response instanceof Response) return response
	return (
		response && typeof response === 'object' && 'data' in response
			? (response as any).data
			: response
	) as any
}

async function load(groupId: string, cookie?: string, locale = 'en-US') {
	const headers = new Headers({ 'accept-language': locale })
	if (cookie) headers.set('cookie', cookie)
	const request = new Request(`${BASE_URL}/groups/${groupId}/edit`, {
		headers,
	})
	return loader({ request, params: { groupId }, context: {} } as any).catch(
		(thrown: unknown) => thrown,
	)
}

async function pngFile(name = 'logo.png') {
	const fixtures = path.join(process.cwd(), 'tests/fixtures/images/user')
	const [first] = (await fs.readdir(fixtures)).filter((f) => f.endsWith('.jpg'))
	const bytes = await fs.readFile(path.join(fixtures, first!))
	return new File([bytes], name, { type: 'image/jpeg' })
}

function statusOf(result: any) {
	return result instanceof Response ? result.status : result?.init?.status
}

test('an organizer can load the edit page', async () => {
	const { group, cookie } = await setUp()
	const result = (await load(group.id, cookie)) as any
	expect(result.group).toMatchObject({
		id: group.id,
		name: 'Mission Caregivers',
		postalCode: '94110',
		country: 'US',
	})
})

test.each([
	{ who: 'a member who is not an organizer', isOrganizer: false },
	{
		who: 'an organizer whose membership is pending',
		isOrganizer: true,
		status: MEMBERSHIP_STATUS.pending,
	},
])(
	'$who cannot load or save the edit page',
	async ({ isOrganizer, status }) => {
		const { group, cookie } = await setUp({ isOrganizer, status })

		expect(statusOf(await load(group.id, cookie))).toBe(403)
		expect(statusOf(await post(group.id, validFields, cookie))).toBe(403)
		const unchanged = await prisma.group.findUniqueOrThrow({
			where: { id: group.id },
		})
		expect(unchanged.name).toBe('Mission Caregivers')
	},
)

test('a logged-out visitor is sent to login', async () => {
	const { group } = await setUp()
	const result = (await load(group.id)) as Response
	expect(result.status).toBe(302)
	expect(result.headers.get('location')).toMatch(/^\/login/)
})

test('an organizer saves the name, description and location', async () => {
	const { group, cookie } = await setUp()

	const response = await post(
		group.id,
		{ ...validFields, postalCode: '15203' },
		cookie,
	)

	expect(response.status).toBe(302)
	expect(response.headers.get('location')).toBe(`/groups/${group.id}`)
	const saved = await prisma.group.findUniqueOrThrow({
		where: { id: group.id },
	})
	expect(saved).toMatchObject({
		name: 'Mission Movers',
		description: 'Thursdays now',
		postalCode: '15203',
		country: 'US',
		...PITTSBURGH,
	})
})

test('clearing the description saves no description', async () => {
	const { group, cookie } = await setUp()
	await post(group.id, { ...validFields, description: '' }, cookie)
	const saved = await prisma.group.findUniqueOrThrow({
		where: { id: group.id },
	})
	expect(saved.description).toBeNull()
})

test("keeping the group's own name isn't a clash", async () => {
	const { group, cookie } = await setUp()
	const response = await post(
		group.id,
		{ ...validFields, name: 'Mission Caregivers' },
		cookie,
	)
	expect(response.status).toBe(302)
})

test('the name of another group nearby is a form error', async () => {
	const { group, cookie } = await setUp()
	await prisma.group.create({
		data: { name: 'SoMa Steppers', postalCode: '94103', ...SF },
	})

	const result = await post(
		group.id,
		{ ...validFields, name: 'soma  steppers' },
		cookie,
	)

	expect(result.result.error.name[0]).toMatch(/already a group called/i)
})

test('a missing zip code is a form error', async () => {
	const { group, cookie } = await setUp()
	const result = await post(
		group.id,
		{ ...validFields, postalCode: '' },
		cookie,
	)
	expect(result.result.error.postalCode[0]).toMatch(/5-digit zip code/i)
})

test('an organizer uploads an image with a description', async () => {
	const { group, cookie } = await setUp()

	const response = await post(
		group.id,
		{
			...validFields,
			image: await pngFile(),
			imageAltText: 'Our walk at Crissy Field',
		},
		cookie,
	)

	expect(response.status).toBe(302)
	const image = await prisma.groupImage.findUniqueOrThrow({
		where: { groupId: group.id },
	})
	expect(image.objectKey).toMatch(
		new RegExp(`^groups/${group.id}/images/\\d+-\\w+\\.png$`),
	)
	expect(image.altText).toBe('Our walk at Crissy Field')
})

test('a new image replaces the old one', async () => {
	const { group, cookie } = await setUp({
		image: { objectKey: 'groups/old.png', altText: 'Old' },
	})

	await post(group.id, { ...validFields, image: await pngFile() }, cookie)

	const images = await prisma.groupImage.findMany({
		where: { groupId: group.id },
	})
	expect(images).toHaveLength(1)
	expect(images[0]!.objectKey).not.toBe('groups/old.png')
	expect(images[0]!.altText).toBeNull()
})

test('saving without a new image keeps it and updates its description', async () => {
	const { group, cookie } = await setUp({
		image: { objectKey: 'groups/old.png', altText: 'Old' },
	})

	await post(group.id, { ...validFields, imageAltText: 'Better' }, cookie)

	const image = await prisma.groupImage.findUniqueOrThrow({
		where: { groupId: group.id },
	})
	expect(image).toMatchObject({
		objectKey: 'groups/old.png',
		altText: 'Better',
	})
})

test('an organizer removes the image', async () => {
	const { group, cookie } = await setUp({
		image: { objectKey: 'groups/old.png' },
	})

	await post(group.id, { ...validFields, removeImage: 'on' }, cookie)

	expect(
		await prisma.groupImage.findUnique({ where: { groupId: group.id } }),
	).toBeNull()
})

test('a file that is not an image is a form error', async () => {
	consoleError.mockImplementation(() => {})
	const { group, cookie } = await setUp()
	const result = await post(
		group.id,
		{
			...validFields,
			image: new File(['hello'], 'notes.txt', { type: 'text/plain' }),
		},
		cookie,
	)
	expect(result.result.error.image[0]).toMatch(/image file/i)
	expect(
		await prisma.groupImage.findUnique({ where: { groupId: group.id } }),
	).toBeNull()
})

test('an image over 3MB is a form error', async () => {
	const { group, cookie } = await setUp()
	const big = new File([new Uint8Array(3 * 1024 * 1024 + 1)], 'big.png', {
		type: 'image/png',
	})
	const result = await post(group.id, { ...validFields, image: big }, cookie)
	expect(result.result.error.image[0]).toMatch(/smaller than 3MB/i)
})

test('an organizer sets the radius in miles', async () => {
	const { group, cookie } = await setUp()
	await post(group.id, { ...validFields, radius: '50' }, cookie)
	const saved = await prisma.group.findUniqueOrThrow({
		where: { id: group.id },
	})
	expect(saved.radius).toBe(50)
})

test('in Canada the radius is shown and entered in km, and stored in miles', async () => {
	const { group, cookie } = await setUp()
	await prisma.group.update({ where: { id: group.id }, data: { radius: 5 } })

	const loaded = (await load(group.id, cookie, 'en-CA')) as any
	expect(loaded.group.radius).toBe(8) // 5 miles is about 8 km

	await post(group.id, { ...validFields, radius: '80' }, cookie, 'en-CA')
	const saved = await prisma.group.findUniqueOrThrow({
		where: { id: group.id },
	})
	expect(saved.radius).toBe(50) // 80 km is about 50 miles
})

test.each([
	{ radius: '0', message: /at least 1/i },
	{ radius: '101', message: /at most 100/i },
	{ radius: '2.5', message: /whole number/i },
	{ radius: '', message: /how far the group reaches/i },
])('a radius of "$radius" is a form error', async ({ radius, message }) => {
	const { group, cookie } = await setUp()
	const result = await post(group.id, { ...validFields, radius }, cookie)
	expect(result.result.error.radius[0]).toMatch(message)
})
