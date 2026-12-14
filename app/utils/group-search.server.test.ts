import { expect, test } from 'vitest'
import { createUser } from '#tests/db-utils.ts'
import { prisma } from './db.server.ts'
import { findGroupsNear, joinGroup } from './group-search.server.ts'
import { milesToKm } from './location.ts'
import { MEMBERSHIP_STATUS } from './user.ts'

// 94103, San Francisco
const origin = { latitude: 37.7726, longitude: -122.4099 }

function createGroup(
	name: string,
	coordinates: { latitude: number; longitude: number } | null,
) {
	return prisma.group.create({
		data: { name, postalCode: '94103', ...coordinates },
	})
}

test('finds groups within the radius, nearest first', async () => {
	// About 2 miles, 18 miles and 34 miles away.
	const mission = await createGroup('Mission', {
		latitude: 37.7485,
		longitude: -122.4184,
	})
	const belmont = await createGroup('Belmont', {
		latitude: 37.5161,
		longitude: -122.2916,
	})
	await createGroup('Cupertino', { latitude: 37.323, longitude: -122.0322 })
	await createGroup('No coordinates yet', null)

	const within20Miles = await findGroupsNear(origin, milesToKm(20))
	expect(within20Miles.map((g) => g.id)).toEqual([mission.id, belmont.id])
	expect(within20Miles[0]!.distanceKm).toBeCloseTo(2.8, 0)

	const within5Miles = await findGroupsNear(origin, milesToKm(5))
	expect(within5Miles.map((g) => g.id)).toEqual([mission.id])
})

test('counts only approved members, and never returns who they are', async () => {
	const group = await createGroup('Mission', origin)
	for (const status of [
		MEMBERSHIP_STATUS.approved,
		MEMBERSHIP_STATUS.approved,
		MEMBERSHIP_STATUS.pending,
		MEMBERSHIP_STATUS.denied,
	]) {
		const user = await prisma.user.create({ data: createUser() })
		await prisma.groupMembership.create({
			data: { userId: user.id, groupId: group.id, status },
		})
	}

	const [found] = await findGroupsNear(origin, 10)
	expect(found?.memberCount).toBe(2)
	expect(found).not.toHaveProperty('memberships')
})

test('joinGroup adds an approved membership once', async () => {
	const group = await createGroup('Mission', origin)
	const user = await prisma.user.create({ data: createUser() })

	expect(await joinGroup(user.id, group.id)).toMatchObject({
		joined: true,
		status: MEMBERSHIP_STATUS.approved,
	})
	expect(await joinGroup(user.id, group.id)).toMatchObject({
		joined: false,
		status: MEMBERSHIP_STATUS.approved,
	})
	const memberships = await prisma.groupMembership.findMany({
		where: { userId: user.id },
	})
	expect(memberships).toHaveLength(1)
	expect(memberships[0]).toMatchObject({
		status: MEMBERSHIP_STATUS.approved,
		isOrganizer: false,
	})
})

test("joinGroup doesn't turn a denied request into a membership", async () => {
	const group = await createGroup('Mission', origin)
	const user = await prisma.user.create({ data: createUser() })
	await prisma.groupMembership.create({
		data: {
			userId: user.id,
			groupId: group.id,
			status: MEMBERSHIP_STATUS.denied,
		},
	})

	expect(await joinGroup(user.id, group.id)).toMatchObject({
		joined: false,
		status: MEMBERSHIP_STATUS.denied,
	})
})

test('joinGroup returns null for a group that does not exist', async () => {
	const user = await prisma.user.create({ data: createUser() })
	expect(await joinGroup(user.id, 'no-such-group')).toBeNull()
})
