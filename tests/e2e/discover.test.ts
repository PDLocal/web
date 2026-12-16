import { faker } from '@faker-js/faker'
import { prisma } from '#app/utils/db.server.ts'
import { KNOWN_POSTAL_CODES } from '#tests/mocks/mapbox.ts'
import { expect, test } from '#tests/playwright-utils.ts'

const SF = KNOWN_POSTAL_CODES['US:94103']!

test('a user with no group finds one near home and joins it', async ({
	page,
	navigate,
	login,
}) => {
	const user = await login()
	await prisma.user.update({
		where: { id: user.id },
		data: { postalCode: '94103', country: 'US', ...SF },
	})
	// A few hundred metres from the user's home.
	const group = await prisma.group.create({
		data: {
			name: `Movers ${faker.string.alphanumeric(8)}`,
			description: 'We walk on Saturdays.',
			postalCode: '94103',
			latitude: SF.latitude + 0.003,
			longitude: SF.longitude,
		},
	})

	try {
		await navigate('/')
		await page.getByRole('link', { name: /discover local groups/i }).click()
		await expect(page).toHaveURL('/discover')
		await page.waitForLoadState('networkidle')

		// Home is the default when the user has saved a location.
		await expect(
			page.getByRole('radio', { name: /my home location/i }),
		).toBeChecked()
		await page.getByRole('radio', { name: /within 5 miles/i }).check()
		await page.getByRole('button', { name: /find groups/i }).click()

		const results = page.getByRole('heading', {
			name: /within 5 miles of your home/i,
		})
		await expect(results).toBeFocused()

		// The whole card opens the details (#43): click near its corner, on
		// the image, away from the group's name. (The name's button stretches
		// over the card, so the click lands on it.)
		const card = page.getByRole('article').filter({
			has: page.getByRole('heading', { name: group.name }),
		})
		await card.click({ position: { x: 24, y: 24 } })
		const dialog = page.getByRole('dialog', { name: group.name })
		await expect(dialog).toBeVisible()
		await expect(dialog.getByText('We walk on Saturdays.')).toBeVisible()

		// Escape closes it without joining; then open it again and join.
		await page.keyboard.press('Escape')
		await expect(dialog).toBeHidden()
		// The group's name is the card's button, for keyboards and screen readers.
		await page.getByRole('button', { name: group.name, exact: true }).click()
		await dialog.getByRole('button', { name: /join this group/i }).click()

		await expect(page).toHaveURL(`/groups/${group.id}`)
		await expect(
			page.getByRole('heading', { level: 1, name: group.name }),
		).toBeVisible()
		const membership = await prisma.groupMembership.findUniqueOrThrow({
			where: { userId_groupId: { userId: user.id, groupId: group.id } },
		})
		expect(membership.status).toBe('approved')

		// Now a member, the home page no longer offers to discover groups.
		await navigate('/')
		await expect(
			page.getByRole('link', { name: /discover local groups/i }),
		).toBeHidden()
	} finally {
		await prisma.group.delete({ where: { id: group.id } })
	}
})

test('searching where there are no groups offers to start one', async ({
	page,
	navigate,
	login,
}) => {
	await login()
	await navigate('/discover')
	await page.waitForLoadState('networkidle')

	// Without a saved location, home can't be chosen.
	await expect(
		page.getByRole('radio', { name: /my home location/i }),
	).toBeDisabled()

	// The mock geocoder puts unlisted codes at made-up spots, far from the test groups.
	await page.getByRole('textbox', { name: /zip code/i }).fill('59001')
	await page.getByRole('radio', { name: /within 5 miles/i }).check()
	await page.getByRole('button', { name: /find groups/i }).click()

	await expect(
		page.getByRole('heading', { name: /no groups within 5 miles of 59001/i }),
	).toBeFocused()

	// Searching further out also updates "How far?" to match.
	await page
		.getByRole('button', { name: /look within 10 miles instead/i })
		.click()
	await expect(
		page.getByRole('heading', { name: /no groups within 10 miles of 59001/i }),
	).toBeFocused()
	await expect(
		page.getByRole('radio', { name: /within 10 miles/i }),
	).toBeChecked()
	await expect(
		page.getByRole('button', { name: /start a new group/i }),
	).toBeVisible()

	// A failed search keeps the user's choice instead of jumping back.
	await page.getByRole('textbox', { name: /zip code/i }).fill('00000')
	await page.getByRole('radio', { name: /within 5 miles/i }).check()
	await page.getByRole('button', { name: /find groups/i }).click()
	await expect(page.getByText(/couldn't find 00000/i)).toBeVisible()
	await expect(
		page.getByRole('radio', { name: /within 5 miles/i }),
	).toBeChecked()
})

test.describe('with the browser sharing its location', () => {
	test.use({
		permissions: ['geolocation'],
		geolocation: { latitude: SF.latitude, longitude: SF.longitude },
	})

	test('a search from the current location finds nearby groups', async ({
		page,
		navigate,
		login,
	}) => {
		await login()
		const group = await prisma.group.create({
			data: {
				name: `Walkers ${faker.string.alphanumeric(8)}`,
				postalCode: '94103',
				latitude: SF.latitude,
				longitude: SF.longitude + 0.003,
			},
		})
		try {
			await navigate('/discover')
			await page.waitForLoadState('networkidle')
			await page.getByRole('radio', { name: /my current location/i }).check()
			await page.getByRole('radio', { name: /within 5 miles/i }).check()
			await page.getByRole('button', { name: /find groups/i }).click()

			await expect(
				page.getByRole('heading', {
					name: /within 5 miles of your current location/i,
				}),
			).toBeFocused()
			await expect(
				page.getByRole('heading', { level: 3, name: group.name }),
			).toBeVisible()
		} finally {
			await prisma.group.delete({ where: { id: group.id } })
		}
	})
})
