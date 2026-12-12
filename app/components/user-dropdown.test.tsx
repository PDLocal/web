/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { createRoutesStub } from 'react-router'
import { expect, test } from 'vitest'
import { UserDropdown } from './user-dropdown.tsx'

async function openMenu(groupNames: string[]) {
	const App = createRoutesStub([
		{
			id: 'root',
			path: '/',
			Component: UserDropdown,
			loader: () => ({
				user: {
					id: 'user-1',
					firstName: 'Kody',
					lastName: 'Dodds',
					image: null,
					roles: [],
					memberships: groupNames.map((name) => ({
						groupId: `id-${name}`,
						isOrganizer: false,
						group: { name },
					})),
				},
			}),
			HydrateFallback: () => <div>Loading...</div>,
		},
	])
	render(<App />)
	await userEvent.click(await screen.findByRole('link', { name: 'User menu' }))
	return (await screen.findAllByRole('menuitem')).map((item) => [
		item.textContent,
		item.getAttribute('href'),
	])
}

test('the user menu links to each of the user’s groups', async () => {
	expect(await openMenu(['Movers', 'Shakers'])).toEqual([
		['Movers', '/groups/id-Movers'],
		['Shakers', '/groups/id-Shakers'],
		['Profile', '/users/user-1'],
		['Logout', null],
	])
})

test('the user menu has no group links for a user with no groups', async () => {
	expect(await openMenu([])).toEqual([
		['Profile', '/users/user-1'],
		['Logout', null],
	])
})
