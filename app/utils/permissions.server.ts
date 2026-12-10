import { data } from 'react-router'
import { requireUserId } from './auth.server.ts'
import { prisma } from './db.server.ts'
import {
	MEMBERSHIP_STATUS,
	type PermissionString,
	parsePermissionString,
} from './user.ts'

export async function requireUserWithPermission(
	request: Request,
	permission: PermissionString,
) {
	const userId = await requireUserId(request)
	const permissionData = parsePermissionString(permission)
	const user = await prisma.user.findFirst({
		select: { id: true },
		where: {
			id: userId,
			roles: {
				some: {
					permissions: {
						some: {
							...permissionData,
							access: permissionData.access
								? { in: permissionData.access }
								: undefined,
						},
					},
				},
			},
		},
	})
	if (!user) {
		throw data(
			{
				error: 'Unauthorized',
				requiredPermission: permissionData,
				message: `Unauthorized: required permissions: ${permission}`,
			},
			{ status: 403 },
		)
	}
	return user.id
}

export async function requireUserWithRole(request: Request, name: string) {
	const userId = await requireUserId(request)
	const user = await prisma.user.findFirst({
		select: { id: true },
		where: { id: userId, roles: { some: { name } } },
	})
	if (!user) {
		throw data(
			{
				error: 'Unauthorized',
				requiredRole: name,
				message: `Unauthorized: required role: ${name}`,
			},
			{ status: 403 },
		)
	}
	return user.id
}

/**
 * Requires the logged-in user to be an approved member of the group
 * (organizers count). Returns the userId and their membership.
 *
 * This checks membership only. Admin access to any group goes through
 * `requireUserWithPermission(request, 'update:group:any')` and friends.
 */
export async function requireGroupMember(request: Request, groupId: string) {
	const userId = await requireUserId(request)
	const membership = await getApprovedMembership(userId, groupId)
	if (!membership) {
		throw data(
			{
				error: 'Unauthorized',
				requiredMembership: { groupId },
				message: `Unauthorized: must be a member of group ${groupId}`,
			},
			{ status: 403 },
		)
	}
	return { userId, membership }
}

/**
 * Requires the logged-in user to be an approved organizer of the group.
 * Returns the userId and their membership.
 */
export async function requireGroupOrganizer(request: Request, groupId: string) {
	const userId = await requireUserId(request)
	const membership = await getApprovedMembership(userId, groupId)
	if (!membership?.isOrganizer) {
		throw data(
			{
				error: 'Unauthorized',
				requiredMembership: { groupId, isOrganizer: true },
				message: `Unauthorized: must be an organizer of group ${groupId}`,
			},
			{ status: 403 },
		)
	}
	return { userId, membership }
}

function getApprovedMembership(userId: string, groupId: string) {
	return prisma.groupMembership.findFirst({
		select: { id: true, groupId: true, isOrganizer: true },
		where: { userId, groupId, status: MEMBERSHIP_STATUS.approved },
	})
}
