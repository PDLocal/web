import { invariant } from '@epic-web/invariant'
import { faker } from '@faker-js/faker'
import { verifyUserPassword } from '#app/utils/auth.server.ts'
import { prisma } from '#app/utils/db.server.ts'
import { readEmail } from '#tests/mocks/utils.ts'
import { expect, test, createUser, waitFor } from '#tests/playwright-utils.ts'

const CODE_REGEX = /Here's your verification code: (?<code>[\d\w]+)/

test('Users can update their basic info', async ({ page, navigate, login }) => {
	const user = await login()
	await navigate('/settings/profile')

	const newUserData = createUser()

	await page
		.getByRole('textbox', { name: /^first name/i })
		.fill(newUserData.firstName)
	await page
		.getByRole('textbox', { name: /^last name/i })
		.fill(newUserData.lastName)

	await page.getByRole('button', { name: /^save changes/i }).click()

	await expect(async () => {
		const updated = await prisma.user.findUniqueOrThrow({
			where: { id: user.id },
			select: { firstName: true, lastName: true },
		})
		expect(updated).toEqual({
			firstName: newUserData.firstName,
			lastName: newUserData.lastName,
		})
	}).toPass()
})

test('Users can update their password', async ({ page, navigate, login }) => {
	const oldPassword = faker.internet.password()
	const newPassword = faker.internet.password()
	const user = await login({ password: oldPassword })
	await navigate('/settings/profile')

	await page.getByRole('link', { name: /change password/i }).click()

	await page
		.getByRole('textbox', { name: /^current password/i })
		.fill(oldPassword)
	await page.getByRole('textbox', { name: /^new password/i }).fill(newPassword)
	await page
		.getByRole('textbox', { name: /^confirm new password/i })
		.fill(newPassword)

	await page.getByRole('button', { name: /^change password/i }).click()

	await expect(page).toHaveURL(`/settings/profile`)

	const { email } = user
	expect(
		await verifyUserPassword({ email }, oldPassword),
		'Old password still works',
	).toBeNull()
	expect(
		await verifyUserPassword({ email }, newPassword),
		'New password does not work',
	).toEqual({ id: user.id })
})

test('Users can update their profile photo', async ({
	page,
	navigate,
	login,
}) => {
	const user = await login()
	await navigate('/settings/profile')

	const beforeSrc = await page
		.getByRole('main')
		.getByRole('img', { name: `${user.firstName} ${user.lastName}` })
		.getAttribute('src')

	await page.getByRole('link', { name: /change profile photo/i }).click()

	await expect(page).toHaveURL(`/settings/profile/photo`)

	// The file input is labelled "Change". Match it exactly: a loose /change/i
	// would also match the profile page's "Change profile photo" link if that
	// page were still showing. setInputFiles waits for the input to appear.
	await page
		.getByLabel('Change', { exact: true })
		.setInputFiles('./tests/fixtures/images/user/kody.png')

	await page.getByRole('button', { name: /save/i }).click()

	await expect(
		page,
		'Was not redirected after saving the profile photo',
	).toHaveURL(`/settings/profile`)

	const afterSrc = await page
		.getByRole('main')
		.getByRole('img', { name: `${user.firstName} ${user.lastName}` })
		.getAttribute('src')

	// not sure how to get the before/after src with getAttribute inline
	// eslint-disable-next-line playwright/prefer-web-first-assertions
	expect(beforeSrc).not.toEqual(afterSrc)
})

test('Users can change their email address', async ({
	page,
	navigate,
	login,
}) => {
	const preUpdateUser = await login()
	const newEmailAddress = faker.internet.email().toLowerCase()
	expect(preUpdateUser.email).not.toEqual(newEmailAddress)
	await navigate('/settings/profile')
	await page.getByRole('link', { name: /change email/i }).click()
	await page.getByRole('textbox', { name: /new email/i }).fill(newEmailAddress)
	await page.getByRole('button', { name: /send confirmation/i }).click()
	await expect(page.getByText(/check your email/i)).toBeVisible()
	const email = await waitFor(() => readEmail(newEmailAddress), {
		errorMessage: 'Confirmation email was not sent',
	})
	invariant(email, 'Email was not sent')
	const codeMatch = email.text.match(CODE_REGEX)
	const code = codeMatch?.groups?.code
	invariant(code, 'Onboarding code not found')
	await page.getByRole('textbox', { name: /code/i }).fill(code)
	await page.getByRole('button', { name: /submit/i }).click()
	await expect(page.getByText(/email changed/i)).toBeVisible()

	const updatedUser = await prisma.user.findUnique({
		where: { id: preUpdateUser.id },
		select: { email: true },
	})
	invariant(updatedUser, 'Updated user not found')
	expect(updatedUser.email).toBe(newEmailAddress)
	const noticeEmail = await waitFor(() => readEmail(preUpdateUser.email), {
		errorMessage: 'Notice email was not sent',
	})
	expect(noticeEmail.subject).toContain('changed')
})

test('Users can set, fix and remove their location', async ({
	page,
	navigate,
	login,
}) => {
	const user = await login()
	await navigate('/settings/profile')
	// The form shows its errors via JavaScript, so wait until the page has it.
	await page.waitForLoadState('networkidle')

	const country = page.getByRole('combobox', { name: /^country/i })
	const postalCode = page.getByRole('textbox', { name: /^zip code/i })
	const saveLocation = page.getByRole('button', { name: /^save location/i })

	// A code the geocoder doesn't know is refused, and nothing is saved.
	await postalCode.fill('00000')
	await saveLocation.click()
	await expect(page.getByText(/couldn't find 00000/i)).toBeVisible()
	await expect(postalCode).toHaveAttribute('aria-invalid', 'true')

	// A Canadian postal code, typed loosely, is saved in its standard form.
	await country.selectOption('CA')
	await postalCode.fill('m5v3l9')
	await saveLocation.click()
	await expect(page.getByText(/location is saved/i)).toBeVisible()
	await expect(async () => {
		const updated = await prisma.user.findUniqueOrThrow({
			where: { id: user.id },
			select: { postalCode: true, country: true, latitude: true },
		})
		expect(updated).toEqual({
			postalCode: 'M5V 3L9',
			country: 'CA',
			latitude: expect.any(Number),
		})
	}).toPass()

	// Clearing the code removes the location.
	await postalCode.fill('')
	await saveLocation.click()
	await expect(async () => {
		const updated = await prisma.user.findUniqueOrThrow({
			where: { id: user.id },
			select: { postalCode: true, country: true, latitude: true },
		})
		expect(updated).toEqual({ postalCode: null, country: null, latitude: null })
	}).toPass()
})
