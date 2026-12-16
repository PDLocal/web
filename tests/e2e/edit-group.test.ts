import path from 'node:path'
import { faker } from '@faker-js/faker'
import { prisma } from '#app/utils/db.server.ts'
import { expect, test } from '#tests/playwright-utils.ts'

/** A made-up zip code, so no seeded group is nearby. */
function randomZip() {
	return `${faker.number.int({ min: 3, max: 8 })}${faker.string.numeric(4)}`
}

const IMAGE = path.join(process.cwd(), 'tests/fixtures/images/user/0.jpg')

test('an organizer edits the group and adds an image', async ({
	page,
	navigate,
	login,
}) => {
	const user = await login()
	const name = `Walkers ${faker.string.alphanumeric(8)}`
	const newName = `${name} Too`
	const group = await prisma.group.create({
		data: {
			name,
			description: 'Tuesdays',
			postalCode: randomZip(),
			memberships: { create: { userId: user.id, isOrganizer: true } },
		},
	})

	try {
		await navigate('/groups/:groupId', { groupId: group.id })
		await page.waitForLoadState('networkidle') // ensure js is fully loaded.
		await page.getByRole('link', { name: 'Edit group' }).click()
		await expect(page).toHaveURL(`/groups/${group.id}/edit`)
		await expect(
			page.getByRole('textbox', { name: /group name/i }),
		).toHaveValue(name)

		await page.getByRole('textbox', { name: /group name/i }).fill(newName)
		await page
			.getByRole('textbox', { name: /^description/i })
			.fill('Thursdays at the lake')
		const zip = randomZip()
		await page.getByRole('textbox', { name: /zip code/i }).fill(zip)
		await page.getByRole('spinbutton', { name: /how far/i }).fill('50')

		await page.getByLabel('Choose an image').setInputFiles(IMAGE)
		await expect(page.getByRole('img', { name: /preview/i })).toBeVisible()
		await expect(page.getByRole('status')).toContainText('0.jpg')
		await page
			.getByRole('textbox', { name: /describe the image/i })
			.fill('Our group at the lake')

		await page.getByRole('button', { name: 'Save changes' }).click()

		await expect(page).toHaveURL(`/groups/${group.id}`)
		await expect(
			page.getByRole('heading', { level: 1, name: newName }),
		).toBeVisible()
		await expect(
			page.getByRole('img', { name: 'Our group at the lake' }),
		).toBeVisible()
		await expect(page.getByText('Thursdays at the lake')).toBeVisible()
		await expect(page.getByText('50 miles')).toBeVisible()

		const saved = await prisma.group.findUniqueOrThrow({
			where: { id: group.id },
			include: { image: true },
		})
		expect(saved).toMatchObject({ name: newName, postalCode: zip, radius: 50 })
		expect(saved.image?.objectKey).toMatch(`groups/${group.id}/images/`)
	} finally {
		await prisma.group.deleteMany({ where: { id: group.id } })
	}
})

test('a member who is not an organizer cannot edit the group', async ({
	page,
	navigate,
	login,
}) => {
	const user = await login()
	const group = await prisma.group.create({
		data: {
			name: `Members ${faker.string.alphanumeric(8)}`,
			postalCode: randomZip(),
			memberships: { create: { userId: user.id } },
		},
	})

	try {
		await navigate('/groups/:groupId', { groupId: group.id })
		await expect(
			page.getByRole('heading', { level: 1, name: group.name }),
		).toBeVisible()
		await expect(page.getByRole('link', { name: 'Edit group' })).toHaveCount(0)

		await navigate('/groups/:groupId/edit', { groupId: group.id })
		await expect(
			page.getByRole('heading', { name: /only the group's organizers/i }),
		).toBeVisible()
	} finally {
		await prisma.group.deleteMany({ where: { id: group.id } })
	}
})
