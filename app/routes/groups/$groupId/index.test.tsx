/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react'
import { createRoutesStub } from 'react-router'
import setCookieParser from 'set-cookie-parser'
import { expect, test } from 'vitest'
import { getSessionExpirationDate, sessionKey } from '#app/utils/auth.server.ts'
import { prisma } from '#app/utils/db.server.ts'
import { authSessionStorage } from '#app/utils/session.server.ts'
import { MEMBERSHIP_STATUS } from '#app/utils/user.ts'
import { createUser } from '#tests/db-utils.ts'
import { consoleError } from '#tests/setup/setup-test-env.ts'
import { default as GroupRoute, ErrorBoundary, loader } from './index.tsx'

function createGroup() {
	return prisma.group.create({
		data: {
			name: 'Pittsburgh Movers',
			description: 'We meet on Tuesdays',
			postalCode: '15203',
			radius: 40,
			image: { create: { objectKey: 'user/0.jpg', altText: 'Our picnic' } },
		},
	})
}

async function createLoggedInUser() {
	const user = await prisma.user.create({ data: createUser() })
	const session = await prisma.session.create({
		data: { userId: user.id, expirationDate: getSessionExpirationDate() },
	})
	const authSession = await authSessionStorage.getSession()
	authSession.set(sessionKey, session.id)
	const { name, value } = setCookieParser.parseString(
		await authSessionStorage.commitSession(authSession),
	)
	return {
		userId: user.id,
		cookie: new URLSearchParams({ [name]: value }).toString(),
	}
}

function renderGroupPage(groupId: string, cookie?: string) {
	const App = createRoutesStub([
		{
			path: '/groups/:groupId',
			Component: GroupRoute as any,
			ErrorBoundary,
			loader: async (args: any) => {
				if (cookie) args.request.headers.set('cookie', cookie)
				return loader(args)
			},
			HydrateFallback: () => <div>Loading...</div>,
		},
		{ path: '/login', Component: () => <h1>Login page</h1> },
	])
	render(<App initialEntries={[`/groups/${groupId}`]} />)
}

async function expectMembersOnly() {
	await screen.findByRole('heading', { name: /only for members/i })
	expect(screen.queryByText('Pittsburgh Movers')).toBeNull()
	expect(screen.queryByText('We meet on Tuesdays')).toBeNull()
}

test.each([{ isOrganizer: false }, { isOrganizer: true }])(
	'an approved member sees the group (isOrganizer: $isOrganizer)',
	async ({ isOrganizer }) => {
		const group = await createGroup()
		const { userId, cookie } = await createLoggedInUser()
		await prisma.groupMembership.create({
			data: { userId, groupId: group.id, isOrganizer },
		})

		renderGroupPage(group.id, cookie)

		await screen.findByRole('heading', { level: 1, name: group.name })
		screen.getByRole('img', { name: 'Our picnic' })
		screen.getByText('We meet on Tuesdays')
		screen.getByText('15203, United States')
		screen.getByText('40 miles')
		screen.getByText('Created')
		screen.getByText('Last updated')
		screen.getByText(group.id)

		// Only organizers can edit the group (#11).
		const edit = screen.queryByRole('link', { name: 'Edit group' })
		if (isOrganizer) {
			expect(edit?.getAttribute('href')).toBe(`/groups/${group.id}/edit`)
		} else {
			expect(edit).toBeNull()
		}
	},
)

test('a group with no image or description still renders', async () => {
	const group = await prisma.group.create({
		data: { name: 'Bare group', postalCode: '15203' },
	})
	const { userId, cookie } = await createLoggedInUser()
	await prisma.groupMembership.create({ data: { userId, groupId: group.id } })

	renderGroupPage(group.id, cookie)

	await screen.findByRole('heading', { level: 1, name: 'Bare group' })
	screen.getByText('No description yet')
	expect(screen.queryByRole('img')).toBeNull()
})

test.each([MEMBERSHIP_STATUS.pending, MEMBERSHIP_STATUS.denied])(
	'a user whose membership is %s cannot see the group',
	async (status) => {
		consoleError.mockImplementation(() => {})
		const group = await createGroup()
		const { userId, cookie } = await createLoggedInUser()
		await prisma.groupMembership.create({
			data: { userId, groupId: group.id, status },
		})

		renderGroupPage(group.id, cookie)
		await expectMembersOnly()
	},
)

test('a member of a different group cannot see the group', async () => {
	consoleError.mockImplementation(() => {})
	const group = await createGroup()
	const otherGroup = await prisma.group.create({
		data: { name: 'Other group', postalCode: '15203' },
	})
	const { userId, cookie } = await createLoggedInUser()
	await prisma.groupMembership.create({
		data: { userId, groupId: otherGroup.id },
	})

	renderGroupPage(group.id, cookie)
	await expectMembersOnly()
})

test('a group that does not exist looks the same as one you are not in', async () => {
	consoleError.mockImplementation(() => {})
	const { cookie } = await createLoggedInUser()

	renderGroupPage('nope', cookie)
	await expectMembersOnly()
})

test('a logged-out visitor is sent to login', async () => {
	const group = await createGroup()

	renderGroupPage(group.id)

	await screen.findByRole('heading', { name: 'Login page' })
})
