import { expect, test } from 'vitest'
import {
	getUserFullName,
	getUserTier,
	isGroupMember,
	isGroupOrganizer,
	userHasPermission,
	userHasRole,
} from './user.ts'

function userWithPermissions(
	...permissions: Array<{ action: string; entity: string; access: string }>
) {
	return {
		roles: [{ name: 'test-role', permissions }],
	}
}

test('a plain group member can read:group:member but not update:group:own', () => {
	const member = userWithPermissions({
		action: 'read',
		entity: 'group',
		access: 'member',
	})

	expect(userHasPermission(member, 'read:group:member')).toBe(true)
	expect(userHasPermission(member, 'update:group:own')).toBe(false)
	expect(userHasPermission(member, 'read:group:any')).toBe(false)
})

test('a group organizer can read:group:own and update:group:own', () => {
	const organizer = userWithPermissions(
		{ action: 'read', entity: 'group', access: 'own' },
		{ action: 'update', entity: 'group', access: 'own' },
	)

	expect(userHasPermission(organizer, 'read:group:own')).toBe(true)
	expect(userHasPermission(organizer, 'update:group:own')).toBe(true)
	// holding the organizer-tier permission doesn't imply the member tier —
	// route code is responsible for picking the right string per group
	expect(userHasPermission(organizer, 'read:group:member')).toBe(false)
})

test('an admin can act on any group regardless of membership', () => {
	const admin = userWithPermissions(
		{ action: 'read', entity: 'group', access: 'any' },
		{ action: 'update', entity: 'group', access: 'any' },
		{ action: 'delete', entity: 'group', access: 'any' },
	)

	expect(userHasPermission(admin, 'read:group:any')).toBe(true)
	expect(userHasPermission(admin, 'update:group:any')).toBe(true)
	expect(userHasPermission(admin, 'delete:group:any')).toBe(true)
})

test('a user with no permissions has none', () => {
	expect(userHasPermission(userWithPermissions(), 'read:group:member')).toBe(
		false,
	)
	expect(userHasPermission(null, 'read:group:member')).toBe(false)
})

test('userHasRole checks the new organizer role like any other', () => {
	const organizer = { roles: [{ name: 'organizer', permissions: [] }] }
	expect(userHasRole(organizer, 'organizer')).toBe(true)
	expect(userHasRole(organizer, 'admin')).toBe(false)
	expect(userHasRole(null, 'organizer')).toBe(false)
})

function userWithMemberships(
	...memberships: Array<{ groupId: string; isOrganizer: boolean }>
) {
	return {
		roles: [{ name: 'user', permissions: [] }],
		memberships: memberships.map((m) => ({ ...m, group: { name: m.groupId } })),
	}
}

test('isGroupMember is per-group and counts organizers', () => {
	const user = userWithMemberships(
		{ groupId: 'g1', isOrganizer: false },
		{ groupId: 'g2', isOrganizer: true },
	)
	expect(isGroupMember(user, 'g1')).toBe(true)
	expect(isGroupMember(user, 'g2')).toBe(true)
	expect(isGroupMember(user, 'g3')).toBe(false)
	expect(isGroupMember(null, 'g1')).toBe(false)
	expect(isGroupMember(undefined, 'g1')).toBe(false)
})

test('isGroupOrganizer is per-group', () => {
	const user = userWithMemberships(
		{ groupId: 'g1', isOrganizer: false },
		{ groupId: 'g2', isOrganizer: true },
	)
	expect(isGroupOrganizer(user, 'g1')).toBe(false)
	expect(isGroupOrganizer(user, 'g2')).toBe(true)
	expect(isGroupOrganizer(user, 'g3')).toBe(false)
	expect(isGroupOrganizer(null, 'g2')).toBe(false)
})

test('getUserTier returns the highest tier from issue #9', () => {
	expect(getUserTier(null)).toBe('anonymous')
	expect(getUserTier(undefined)).toBe('anonymous')
	expect(getUserTier(userWithMemberships())).toBe('registered')
	expect(
		getUserTier(userWithMemberships({ groupId: 'g1', isOrganizer: false })),
	).toBe('member')
	expect(
		getUserTier(
			userWithMemberships(
				{ groupId: 'g1', isOrganizer: false },
				{ groupId: 'g2', isOrganizer: true },
			),
		),
	).toBe('organizer')
	expect(
		getUserTier({
			roles: [{ name: 'admin', permissions: [] }],
			memberships: [],
		}),
	).toBe('admin')
})

test('getUserFullName joins first and last name', () => {
	expect(getUserFullName({ firstName: 'Kody', lastName: 'Dodds' })).toBe(
		'Kody Dodds',
	)
	expect(getUserFullName({ firstName: 'Cher', lastName: '' })).toBe('Cher')
})
