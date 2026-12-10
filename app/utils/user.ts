import { useRouteLoaderData } from 'react-router'
import { type loader as rootLoader } from '#app/root.tsx'

function isUser(
	user: any,
): user is Awaited<ReturnType<typeof rootLoader>>['data']['user'] {
	return user && typeof user === 'object' && typeof user.id === 'string'
}

export function useOptionalUser() {
	const data = useRouteLoaderData<typeof rootLoader>('root')
	if (!data || !isUser(data.user)) {
		return undefined
	}
	return data.user
}

export function useUser() {
	const maybeUser = useOptionalUser()
	if (!maybeUser) {
		throw new Error(
			'No user found in root loader, but user is required by useUser. If user is optional, try useOptionalUser instead.',
		)
	}
	return maybeUser
}

type Action = 'create' | 'read' | 'update' | 'delete'
type Entity = 'user' | 'group'
// 'member' sits between 'own' and 'any': associated with a specific group
// (e.g. a member) but not the organizer of it. Only meaningful for 'group'.
type Access = 'own' | 'member' | 'any' | 'own,any' | 'any,own'
export type PermissionString =
	| `${Action}:${Entity}`
	| `${Action}:${Entity}:${Access}`

export function parsePermissionString(permissionString: PermissionString) {
	const [action, entity, access] = permissionString.split(':') as [
		Action,
		Entity,
		Access | undefined,
	]
	return {
		action,
		entity,
		access: access ? (access.split(',') as Array<Access>) : undefined,
	}
}

export function userHasPermission(
	user: Pick<ReturnType<typeof useUser>, 'roles'> | null | undefined,
	permission: PermissionString,
) {
	if (!user) return false
	const { action, entity, access } = parsePermissionString(permission)
	return user.roles.some((role) =>
		role.permissions.some(
			(permission) =>
				permission.entity === entity &&
				permission.action === action &&
				(!access || access.includes(permission.access)),
		),
	)
}

export function userHasRole(
	user: Pick<ReturnType<typeof useUser>, 'roles'> | null,
	role: string,
) {
	if (!user) return false
	return user.roles.some((r) => r.name === role)
}

/**
 * Values of `GroupMembership.status`. Only `approved` memberships make a user
 * a member (or organizer) of a group; `pending` and `denied` never do.
 */
export const MEMBERSHIP_STATUS = {
	pending: 'pending',
	approved: 'approved',
	denied: 'denied',
} as const
export type MembershipStatus =
	(typeof MEMBERSHIP_STATUS)[keyof typeof MEMBERSHIP_STATUS]

type UserWithMemberships = Pick<ReturnType<typeof useUser>, 'memberships'>

/**
 * True if the user is an approved member of the group (organizers included,
 * since an organizer is a member with `isOrganizer` set). The root loader only
 * loads approved memberships, so no status check is needed here.
 */
export function isGroupMember(
	user: UserWithMemberships | null | undefined,
	groupId: string,
) {
	if (!user) return false
	return user.memberships.some((m) => m.groupId === groupId)
}

/** True if the user is an approved organizer of the group. */
export function isGroupOrganizer(
	user: UserWithMemberships | null | undefined,
	groupId: string,
) {
	if (!user) return false
	return user.memberships.some((m) => m.groupId === groupId && m.isOrganizer)
}

/**
 * The tiers from issue #9, from least to most access. Membership and
 * organizer status are per-group; this gives the user's highest tier across
 * all their groups, which is what site-wide UI (nav, post-login redirect)
 * needs. Use `isGroupMember` / `isGroupOrganizer` for a specific group.
 */
export type UserTier =
	| 'anonymous'
	| 'registered'
	| 'member'
	| 'organizer'
	| 'admin'

export function getUserTier(
	user:
		| (UserWithMemberships & Pick<ReturnType<typeof useUser>, 'roles'>)
		| null
		| undefined,
): UserTier {
	if (!user) return 'anonymous'
	if (userHasRole(user, 'admin')) return 'admin'
	if (user.memberships.some((m) => m.isOrganizer)) return 'organizer'
	if (user.memberships.length > 0) return 'member'
	return 'registered'
}

type UserNames = { firstName: string; lastName: string }

/** "Kody Dodds": the full name, for profiles, alt text and search results. */
export function getUserFullName(user: UserNames) {
	return `${user.firstName} ${user.lastName}`.trim()
}
