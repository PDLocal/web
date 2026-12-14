/**
 * Finds groups near a point (#7). Groups store their own coordinates (#34),
 * so this needs no geocoding: it measures the distance to each group.
 */
import { prisma } from './db.server.ts'
import { distanceKm, type Coordinates } from './location.ts'
import { MEMBERSHIP_STATUS } from './user.ts'

export type NearbyGroup = Awaited<ReturnType<typeof findGroupsNear>>[number]

/**
 * Groups within `radiusKm` of `origin`, nearest first. Groups without
 * coordinates (made before #34 and not yet backfilled) are left out.
 */
export async function findGroupsNear(origin: Coordinates, radiusKm: number) {
	// A rough box around the origin, so the database skips far-away groups.
	// The exact distance check below trims the box's corners. 111 km is about
	// one degree of latitude; a degree of longitude shrinks towards the poles.
	const latDelta = radiusKm / 111
	const lonDelta =
		radiusKm /
		(111 * Math.max(Math.cos((origin.latitude * Math.PI) / 180), 0.01))

	const groups = await prisma.group.findMany({
		where: {
			latitude: {
				not: null,
				gte: origin.latitude - latDelta,
				lte: origin.latitude + latDelta,
			},
			longitude: {
				not: null,
				gte: origin.longitude - lonDelta,
				lte: origin.longitude + lonDelta,
			},
		},
		select: {
			id: true,
			name: true,
			description: true,
			postalCode: true,
			country: true,
			latitude: true,
			longitude: true,
			createdAt: true,
			image: { select: { objectKey: true, altText: true } },
			// Only approved members count. Never select who they are: who can
			// see member names is undecided (#26).
			_count: {
				select: {
					memberships: { where: { status: MEMBERSHIP_STATUS.approved } },
				},
			},
		},
	})

	return groups
		.map(({ latitude, longitude, _count, ...group }) => ({
			...group,
			memberCount: _count.memberships,
			distanceKm: distanceKm(origin, {
				latitude: latitude as number,
				longitude: longitude as number,
			}),
		}))
		.filter((group) => group.distanceKm <= radiusKm)
		.sort((a, b) => a.distanceKm - b.distanceKm)
}

/** The fields a group card shows (#7, #33), ready to send to the page. */
export function toGroupCard({ createdAt, ...group }: NearbyGroup) {
	return {
		...group,
		startedDisplay: createdAt.toLocaleDateString('en-US', {
			month: 'long',
			year: 'numeric',
		}),
	}
}

/**
 * Adds the user to the group as an approved member (#7: no approval step
 * yet). Does nothing if they already have a membership row, so joining twice
 * is harmless and a denied request can't be turned into a membership.
 *
 * Returns null if the group doesn't exist.
 */
export async function joinGroup(userId: string, groupId: string) {
	const group = await prisma.group.findUnique({
		where: { id: groupId },
		select: { id: true, name: true },
	})
	if (!group) return null

	const existing = await prisma.groupMembership.findUnique({
		where: { userId_groupId: { userId, groupId } },
		select: { status: true },
	})
	if (existing) return { group, status: existing.status, joined: false }

	await prisma.groupMembership.create({
		data: { userId, groupId, status: MEMBERSHIP_STATUS.approved },
	})
	return { group, status: MEMBERSHIP_STATUS.approved, joined: true }
}
