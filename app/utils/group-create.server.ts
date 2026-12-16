/**
 * Starting a group (#33): the rules the server enforces, whatever the page
 * shows.
 */
import { prisma } from './db.server.ts'
import { sendEmail } from './email.server.ts'
import { findGroupsNear } from './group-search.server.ts'
import { type Coordinates, type CountryCode } from './location.ts'
import { MEMBERSHIP_STATUS } from './user.ts'

/** Past this, people have to contact us to organize another group. */
export const MAX_ORGANIZED_GROUPS = 3

export async function countOrganizedGroups(userId: string) {
	return prisma.groupMembership.count({
		where: { userId, isOrganizer: true, status: MEMBERSHIP_STATUS.approved },
	})
}

export async function hasReachedGroupLimit(userId: string) {
	return (await countOrganizedGroups(userId)) >= MAX_ORGANIZED_GROUPS
}

/** Compares names the way people read them: no case, no extra spaces. */
export function normalizeGroupName(name: string) {
	return name.trim().replace(/\s+/g, ' ').toLowerCase()
}

/**
 * A group near `origin` that already has this name, if any. Two groups may
 * share a name only if they're in different areas.
 */
export async function findNameClash(
	name: string,
	origin: Coordinates,
	radiusKm: number,
	/** When editing a group, its own name isn't a clash. */
	{ exceptGroupId }: { exceptGroupId?: string } = {},
) {
	const wanted = normalizeGroupName(name)
	const nearby = await findGroupsNear(origin, radiusKm)
	return nearby.find(
		(group) =>
			group.id !== exceptGroupId && normalizeGroupName(group.name) === wanted,
	)
}

/**
 * Creates the group with the user as its organizer, and gives them the
 * organizer role. Check the limit and the name first.
 */
export async function createGroup({
	userId,
	name,
	description,
	postalCode,
	country,
	latitude,
	longitude,
}: {
	userId: string
	name: string
	description: string | undefined
	postalCode: string
	country: CountryCode
} & Coordinates) {
	return prisma.$transaction(async (tx) => {
		const group = await tx.group.create({
			data: {
				name: name.trim().replace(/\s+/g, ' '),
				description: description?.trim() || null,
				postalCode,
				country,
				latitude,
				longitude,
				memberships: {
					create: {
						userId,
						isOrganizer: true,
						status: MEMBERSHIP_STATUS.approved,
					},
				},
			},
			select: { id: true, name: true, postalCode: true, country: true },
		})
		await tx.user.update({
			where: { id: userId },
			data: { roles: { connect: { name: 'organizer' } } },
		})
		return group
	})
}

/**
 * Tells the site owner about a new group. Never throws: a failed email must
 * not stop the group from being created.
 */
export async function notifyGroupCreated({
	group,
	creator,
}: {
	group: { id: string; name: string; postalCode: string; country: string }
	creator: { firstName: string; lastName: string; email: string }
}) {
	const to = process.env.GROUP_CREATED_NOTIFY_EMAIL
	if (!to) {
		console.error(
			'GROUP_CREATED_NOTIFY_EMAIL is not set, so nobody was told about the new group',
			group.id,
		)
		return
	}
	const creatorName = `${creator.firstName} ${creator.lastName}`.trim()
	const lines = [
		`A new group was started on PD Local.`,
		``,
		`Name: ${group.name}`,
		`Where: ${group.postalCode}, ${group.country}`,
		`Organizer: ${creatorName} <${creator.email}>`,
		`Group ID: ${group.id}`,
	]
	try {
		const result = await sendEmail({
			to,
			subject: `New group: ${group.name}`,
			text: lines.join('\n'),
			html: `<p>${lines.map(escapeHtml).join('<br>')}</p>`,
		})
		if (result.status === 'error') {
			console.error('Could not send the new-group email', result.error)
		}
	} catch (error) {
		console.error('Could not send the new-group email', error)
	}
}

function escapeHtml(text: string) {
	return text
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
}
