import { faker } from '@faker-js/faker'
import { prisma } from '#app/utils/db.server.ts'
import { lookup } from '#tests/mocks/mapbox.ts'
import { expect, test } from '#tests/playwright-utils.ts'

/** A made-up zip code, so no seeded group is nearby. */
function randomZip() {
	return `${faker.number.int({ min: 3, max: 8 })}${faker.string.numeric(4)}`
}

test('with no groups nearby, a user starts one from /discover', async ({
	page,
	navigate,
	login,
}) => {
	const user = await login()
	const zip = randomZip()
	const name = `Caregivers ${faker.string.alphanumeric(8)}`

	try {
		await navigate('/discover')
		await page.waitForLoadState('networkidle')
		await page.getByRole('textbox', { name: /zip code/i }).fill(zip)
		await page.getByRole('button', { name: /find groups/i }).click()
		await expect(
			page.getByRole('heading', { name: /no groups within/i }),
		).toBeFocused()

		await page.getByRole('button', { name: /start a new group/i }).click()
		await expect(page).toHaveURL('/groups/new')
		await expect(
			page.getByRole('heading', { level: 1, name: 'Start a group' }),
		).toBeFocused()
		await expect(page.getByRole('textbox', { name: /zip code/i })).toHaveValue(
			zip,
		)

		await page.getByRole('textbox', { name: /group name/i }).fill(name)
		await page
			.getByRole('textbox', { name: /description/i })
			.fill('For the people who care for someone with PD.')
		await page.getByRole('button', { name: /start the group/i }).click()

		await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
		const group = await prisma.group.findFirstOrThrow({
			where: { name },
			include: { memberships: true },
		})
		await expect(page).toHaveURL(`/groups/${group.id}`)
		expect(group.postalCode).toBe(zip)
		expect(group.memberships).toEqual([
			expect.objectContaining({ userId: user.id, isOrganizer: true }),
		])
	} finally {
		await prisma.group.deleteMany({ where: { name } })
	}
})

test('with groups nearby, a user sees them first and can still start one', async ({
	page,
	navigate,
	login,
}) => {
	await login()
	const zip = randomZip()
	const where = lookup(zip, 'us')!
	const existing = await prisma.group.create({
		data: {
			name: `Movers ${faker.string.alphanumeric(8)}`,
			postalCode: zip,
			latitude: where.latitude,
			longitude: where.longitude,
		},
	})
	const name = `Young-onset ${faker.string.alphanumeric(8)}`

	try {
		await navigate('/discover')
		await page.waitForLoadState('networkidle')
		await page.getByRole('textbox', { name: /zip code/i }).fill(zip)
		await page.getByRole('button', { name: /find groups/i }).click()
		await page.getByRole('button', { name: /start a new group/i }).click()

		await expect(
			page.getByRole('heading', {
				level: 1,
				name: /there is already a group within 20 miles/i,
			}),
		).toBeFocused()
		await expect(
			page.getByRole('heading', { name: existing.name }),
		).toBeVisible()
		await page
			.getByRole('button', { name: /start a new group anyway/i })
			.click()

		// The same name nearby is refused, and the user can fix it.
		const nameField = page.getByRole('textbox', { name: /group name/i })
		await nameField.fill(existing.name.toUpperCase())
		await page.getByRole('button', { name: /start the group/i }).click()
		await expect(
			page.getByText(/there's already a group called/i),
		).toBeVisible()

		await nameField.fill(name)
		await page.getByRole('button', { name: /start the group/i }).click()
		await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
	} finally {
		await prisma.group.deleteMany({
			where: { name: { in: [existing.name, name] } },
		})
	}
})

test('visiting /groups/new directly goes to /discover', async ({
	page,
	navigate,
	login,
}) => {
	await login()
	await navigate('/groups/new')
	await expect(page).toHaveURL('/discover')
})
