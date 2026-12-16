import { invariant } from '@epic-web/invariant'
import { faker } from '@faker-js/faker'
import { type Page } from '@playwright/test'
import { prisma } from '#app/utils/db.server.ts'
import { normalizeEmail } from '#app/utils/providers/provider.ts'
import { NAME_MAX_LENGTH } from '#app/utils/user-validation.ts'
import { readEmail } from '#tests/mocks/utils.ts'
import {
	createUser,
	expect,
	test as base,
	type AppPages,
} from '#tests/playwright-utils.ts'

const URL_REGEX = /(?<url>https?:\/\/[^\s$.?#].[^\s]*)/
const CODE_REGEX = /Here's your verification code: (?<code>[\d\w]+)/
function extractUrl(text: string) {
	const match = text.match(URL_REGEX)
	return match?.groups?.url
}

const test = base.extend<{
	getOnboardingData(): {
		firstName: string
		lastName: string
		email: string
		password: string
	}
}>({
	getOnboardingData: async ({}, use) => {
		const userData = createUser()
		await use(() => {
			const onboardingData = {
				...userData,
				password: faker.internet.password(),
			}
			return onboardingData
		})
		await prisma.user.deleteMany({ where: { email: userData.email } })
	},
})

test('onboarding with link', async ({ page, navigate, getOnboardingData }) => {
	const onboardingData = getOnboardingData()

	await navigate('/')
	await page.getByRole('link', { name: /log in/i }).click()
	await expect(page).toHaveURL('/login')

	const createAccountLink = page.getByRole('link', {
		name: /create an account/i,
	})
	await createAccountLink.click()

	await expect(page).toHaveURL(`/signup`)

	const emailTextbox = page.getByRole('textbox', { name: /email/i })
	await emailTextbox.click()
	await emailTextbox.fill(onboardingData.email)

	await page.getByRole('button', { name: /submit/i }).click()
	await expect(page.getByText(/check your email/i)).toBeVisible()

	const email = await readEmail(onboardingData.email)
	invariant(email, 'Email not found')
	expect(email.to).toBe(onboardingData.email.toLowerCase())
	expect(email.from).toBe('PD Local <hello@pdlocal.org>')
	expect(email.subject).toMatch(/welcome/i)
	const onboardingUrl = extractUrl(email.text) as AppPages
	invariant(onboardingUrl, 'Onboarding URL not found')
	await navigate(onboardingUrl)

	await expect(page).toHaveURL(/\/verify/)

	await page
		.getByRole('main')
		.getByRole('button', { name: /submit/i })
		.click()

	await expect(page).toHaveURL(`/onboarding`)
	await page
		.getByRole('textbox', { name: /^first name/i })
		.fill(onboardingData.firstName)

	await page
		.getByRole('textbox', { name: /^last name/i })
		.fill(onboardingData.lastName)

	await page.getByLabel(/^password/i).fill(onboardingData.password)

	await page.getByLabel(/^confirm password/i).fill(onboardingData.password)

	// Location is optional; this run gives one.
	await page.getByRole('textbox', { name: /^zip code/i }).fill('94103')

	await page.waitForLoadState('networkidle') // ensure js is fully loaded.

	await page.getByRole('checkbox', { name: /terms/i }).check()

	await page.getByLabel(/remember me/i).check()

	await page.getByRole('button', { name: /Create an account/i }).click()

	await expect(page).toHaveURL(`/`)
	await expect(
		page.getByText(`Welcome, ${onboardingData.firstName}!`),
	).toBeVisible()

	// the header button shows the first name only
	await expect(page.getByRole('link', { name: 'User menu' })).toHaveText(
		onboardingData.firstName,
	)

	await page.getByRole('link', { name: 'User menu' }).click()
	await page.getByRole('menuitem', { name: /profile/i }).click()

	const newUser = await prisma.user.findUniqueOrThrow({
		where: { email: onboardingData.email },
		select: {
			id: true,
			firstName: true,
			lastName: true,
			postalCode: true,
			country: true,
			latitude: true,
			longitude: true,
		},
	})
	expect(newUser.firstName).toBe(onboardingData.firstName)
	expect(newUser.lastName).toBe(onboardingData.lastName)
	expect(newUser).toMatchObject({
		postalCode: '94103',
		country: 'US',
		latitude: expect.any(Number),
		longitude: expect.any(Number),
	})
	await expect(page).toHaveURL(`/users/${newUser.id}`)
	await expect(
		page.getByRole('heading', {
			level: 1,
			name: `${onboardingData.firstName} ${onboardingData.lastName}`,
		}),
	).toBeVisible()

	await page.getByRole('link', { name: 'User menu' }).click()
	await page.getByRole('menuitem', { name: /logout/i }).click()
	await expect(page).toHaveURL(`/`)
})

test('onboarding with a short code', async ({
	page,
	navigate,
	getOnboardingData,
}) => {
	const onboardingData = getOnboardingData()

	await navigate('/signup')

	const emailTextbox = page.getByRole('textbox', { name: /email/i })
	await emailTextbox.click()
	await emailTextbox.fill(onboardingData.email)

	await page.getByRole('button', { name: /submit/i }).click()
	await expect(page.getByText(/check your email/i)).toBeVisible()

	const email = await readEmail(onboardingData.email)
	invariant(email, 'Email not found')
	expect(email.to).toBe(onboardingData.email.toLowerCase())
	expect(email.from).toBe('PD Local <hello@pdlocal.org>')
	expect(email.subject).toMatch(/welcome/i)
	const codeMatch = email.text.match(CODE_REGEX)
	const code = codeMatch?.groups?.code
	invariant(code, 'Onboarding code not found')
	await page.getByRole('textbox', { name: /code/i }).fill(code)
	await page.getByRole('button', { name: /submit/i }).click()

	await expect(page).toHaveURL(`/onboarding`)
})

test('an expired signup code says so and offers a new one', async ({
	page,
	navigate,
	getOnboardingData,
}) => {
	const onboardingData = getOnboardingData()

	await navigate('/signup')
	await page.getByRole('textbox', { name: /email/i }).fill(onboardingData.email)
	await page.getByRole('button', { name: /submit/i }).click()
	await expect(page.getByText(/check your email/i)).toBeVisible()

	const email = await readEmail(onboardingData.email)
	invariant(email, 'Email not found')
	const code = email.text.match(CODE_REGEX)?.groups?.code
	invariant(code, 'Onboarding code not found')

	// the code's time runs out before the person gets to it
	await prisma.verification.update({
		where: {
			target_type: {
				target: onboardingData.email.toLowerCase(),
				type: 'onboarding',
			},
		},
		data: { expiresAt: new Date(Date.now() - 1000) },
	})

	await page.getByRole('textbox', { name: /code/i }).fill(code)
	await page.getByRole('button', { name: /submit/i }).click()

	await expect(page.getByText('This code has expired')).toBeVisible()
	await page.getByRole('link', { name: /send me a new code/i }).click()
	await expect(page).toHaveURL('/signup')
})

test('completes onboarding after Google OAuth given valid user details', async ({
	page,
	navigate,
	prepareGoogleUser,
}) => {
	const googleUser = await prepareGoogleUser()

	// let's verify we do not have user with that email in our system:
	expect(
		await prisma.user.findUnique({
			where: { email: normalizeEmail(googleUser.profile.email) },
		}),
	).toBeNull()

	await navigate('/signup')
	await page.getByRole('button', { name: /sign up with google/i }).click()

	await expect(page).toHaveURL(/\/onboarding\/google/)
	await expect(
		page.getByRole('heading', { name: /welcome aboard/i }),
	).toBeVisible()
	await expect(
		page.getByText(`Your email: ${googleUser.profile.email}`),
	).toBeVisible()

	// fields are pre-populated for the user, so we only need to accept
	// terms of service and hit the 'crete an account' button
	const { firstName, lastName } = {
		firstName: googleUser.profile.given_name,
		lastName: googleUser.profile.family_name,
	}
	await expect(page.getByRole('textbox', { name: /^first name/i })).toHaveValue(
		firstName,
	)
	await expect(page.getByRole('textbox', { name: /^last name/i })).toHaveValue(
		lastName,
	)
	const createAccountButton = page.getByRole('button', {
		name: /create an account/i,
	})

	await page.waitForLoadState('networkidle') // ensure js is fully loaded.
	await page
		.getByLabel(/do you agree to our terms of service and privacy policy/i)
		.check()
	await createAccountButton.click()

	await expect(page).toHaveURL('/')
	await expect(page.getByText(/thanks for signing up/i)).toBeVisible()
	await expect(page.getByText(`Welcome, ${firstName}!`)).toBeVisible()

	// internally, a user has been created:
	await prisma.user.findUniqueOrThrow({
		where: { email: normalizeEmail(googleUser.profile.email) },
	})
})

test('logs user in after Google OAuth if they are already registered', async ({
	page,
	navigate,
	prepareGoogleUser,
}) => {
	const googleUser = await prepareGoogleUser()

	// let's verify we do not have user with that email in our system ...
	expect(
		await prisma.user.findUnique({
			where: { email: normalizeEmail(googleUser.profile.email) },
		}),
	).toBeNull()
	// ... and create one:
	const user = await prisma.user.create({
		select: { id: true },
		data: {
			email: normalizeEmail(googleUser.profile.email),
			firstName: faker.person.firstName(),
			lastName: faker.person.lastName(),
		},
	})

	// let's verify there is no connection between the Google user
	// and out app's user:
	const connection = await prisma.connection.findFirst({
		where: { providerName: 'google', userId: user.id },
	})
	expect(connection).toBeNull()

	await navigate('/signup')
	await page.getByRole('button', { name: /sign up with google/i }).click()

	await expect(page).toHaveURL(`/`)
	await expect(
		page.getByText(
			new RegExp(
				`your "${googleUser.profile.email}" google account has been connected`,
				'i',
			),
		),
	).toBeVisible()

	// internally, a connection (rather than a new user) has been created:
	await prisma.connection.findFirstOrThrow({
		where: { providerName: 'google', userId: user.id },
	})
})

test('signs in from the login page with Google when already connected', async ({
	page,
	navigate,
	prepareGoogleUser,
}) => {
	const googleUser = await prepareGoogleUser()
	await prisma.user.create({
		data: {
			email: normalizeEmail(googleUser.profile.email),
			firstName: googleUser.profile.given_name,
			lastName: googleUser.profile.family_name,
			connections: {
				create: { providerName: 'google', providerId: googleUser.profile.sub },
			},
		},
	})

	await navigate('/login')
	await page.getByRole('button', { name: /sign in with google/i }).click()

	await expect(page).toHaveURL('/')
	await expect(page.getByRole('link', { name: /user menu/i })).toContainText(
		googleUser.profile.given_name,
	)
})

test('shows help texts on entering invalid details on onboarding page after Google OAuth', async ({
	page,
	navigate,
	prepareGoogleUser,
}) => {
	const googleUser = await prepareGoogleUser()

	await navigate('/signup')
	await page.getByRole('button', { name: /sign up with google/i }).click()

	await expect(page).toHaveURL(/\/onboarding\/google/)
	await expect(
		page.getByRole('heading', { name: /welcome aboard/i }),
	).toBeVisible()
	await expect(
		page.getByText(`Your email: ${googleUser.profile.email}`),
	).toBeVisible()

	const lastNameInput = page.getByRole('textbox', { name: /^last name/i })

	// notice, how button is currently in 'idle' (neutral) state and so has got no companion
	const createAccountButton = page.getByRole('button', {
		name: /create an account/i,
	})
	await expect(createAccountButton.getByRole('status')).not.toBeVisible()
	await expect(createAccountButton.getByText('error')).not.toBeAttached()

	// empty last name (it's required for accounts)
	await lastNameInput.fill('')
	await createAccountButton.click()

	await expect(createAccountButton.getByRole('status')).toBeVisible()
	await expect(createAccountButton.getByText('error')).toBeAttached()
	await expect(page.getByText(/last name is required/i)).toBeVisible()
	// but we also never checked that privacy consent box
	await expect(
		page.getByText(
			/you must agree to the terms of service and privacy policy/i,
		),
	).toBeVisible()
	await expect(page).toHaveURL(/\/onboarding\/google/)

	// too long last name
	await lastNameInput.fill('x'.repeat(NAME_MAX_LENGTH + 1))
	// we are truncating the user's input
	expect(await lastNameInput.inputValue()).toHaveLength(NAME_MAX_LENGTH)
	await createAccountButton.click()
	await expect(page.getByText(/last name is too long/i)).not.toBeVisible()

	// still unchecked 'terms of service' checkbox
	await lastNameInput.fill(faker.person.lastName())
	await createAccountButton.click()
	await expect(
		page.getByText(/must agree to the terms of service and privacy policy/i),
	).toBeVisible()
	await expect(page).toHaveURL(/\/onboarding\/google/)

	// we are all set up and ...

	await page.waitForLoadState('networkidle') // ensure js is fully loaded.
	await page
		.getByLabel(/do you agree to our terms of service and privacy policy/i)
		.check()
	await createAccountButton.click()
	await expect(createAccountButton.getByText('error')).not.toBeAttached()

	// ... sign up is successful!
	await expect(page.getByText(/thanks for signing up/i)).toBeVisible()
})

test('login as existing user', async ({ page, navigate, insertNewUser }) => {
	const password = faker.internet.password()
	const user = await insertNewUser({ password })
	await navigate('/login')
	await page.getByRole('textbox', { name: /email/i }).fill(user.email)
	await page.getByLabel(/^password$/i).fill(password)
	await page.getByRole('button', { name: /log in/i }).click()
	await expect(page).toHaveURL(`/`)

	await expect(page.getByRole('link', { name: 'User menu' })).toBeVisible()
})

test('login as a group member goes to the group page', async ({
	page,
	navigate,
	insertNewUser,
}) => {
	const password = faker.internet.password()
	const user = await insertNewUser({ password })
	const group = await prisma.group.create({
		data: {
			name: faker.company.name(),
			postalCode: '15203',
			memberships: { create: { userId: user.id } },
		},
	})
	try {
		await navigate('/login')
		await page.getByRole('textbox', { name: /email/i }).fill(user.email)
		await page.getByLabel(/^password$/i).fill(password)
		await page.getByRole('button', { name: /log in/i }).click()

		await expect(page).toHaveURL(`/groups/${group.id}`)
		await expect(page.getByRole('heading', { name: group.name })).toBeVisible()

		// they can get back to the group page after leaving it
		await page.getByRole('link', { name: 'PD Local' }).first().click()
		await expect(page).toHaveURL('/')
		await page.getByRole('link', { name: 'User menu' }).click()
		await page.getByRole('menuitem', { name: group.name }).click()
		await expect(page).toHaveURL(`/groups/${group.id}`)
	} finally {
		await prisma.group.delete({ where: { id: group.id } })
	}
})

test('reset password with a link', async ({
	page,
	navigate,
	insertNewUser,
}) => {
	const originalPassword = faker.internet.password()
	const user = await insertNewUser({ password: originalPassword })
	await navigate('/login')

	await page.getByRole('link', { name: /forgot password/i }).click()
	await expect(page).toHaveURL('/forgot-password')

	await expect(
		page.getByRole('heading', { name: /forgot password/i }),
	).toBeVisible()
	await page.getByRole('textbox', { name: /email/i }).fill(user.email)
	await page.getByRole('button', { name: /recover password/i }).click()
	await expect(page.getByText(/check your email/i)).toBeVisible()

	const email = await readEmail(user.email)
	invariant(email, 'Email not found')
	expect(email.subject).toMatch(/password reset/i)
	expect(email.to).toBe(user.email.toLowerCase())
	expect(email.from).toBe('PD Local <hello@pdlocal.org>')
	const resetPasswordUrl = extractUrl(email.text) as AppPages
	invariant(resetPasswordUrl, 'Reset password URL not found')
	await navigate(resetPasswordUrl)

	await expect(page).toHaveURL(/\/verify/)

	await page
		.getByRole('main')
		.getByRole('button', { name: /submit/i })
		.click()

	await expect(page).toHaveURL(`/reset-password`)
	const newPassword = faker.internet.password()
	await page.getByLabel(/^new password$/i).fill(newPassword)
	await page.getByLabel(/^confirm password$/i).fill(newPassword)

	await page.getByRole('button', { name: /reset password/i }).click()

	await expect(page).toHaveURL('/login')
	await page.getByRole('textbox', { name: /email/i }).fill(user.email)
	await page.getByLabel(/^password$/i).fill(originalPassword)
	await page.getByRole('button', { name: /log in/i }).click()

	await expect(page.getByText(/invalid email or password/i)).toBeVisible()

	await page.getByLabel(/^password$/i).fill(newPassword)
	await page.getByRole('button', { name: /log in/i }).click()

	await expect(page).toHaveURL(`/`)

	await expect(page.getByRole('link', { name: 'User menu' })).toBeVisible()
})

test('reset password with a short code', async ({
	page,
	navigate,
	insertNewUser,
}) => {
	const user = await insertNewUser()
	await navigate('/login')

	await page.getByRole('link', { name: /forgot password/i }).click()
	await expect(page).toHaveURL('/forgot-password')

	await expect(
		page.getByRole('heading', { name: /forgot password/i }),
	).toBeVisible()
	await page.getByRole('textbox', { name: /email/i }).fill(user.email)
	await page.getByRole('button', { name: /recover password/i }).click()
	await expect(page.getByText(/check your email/i)).toBeVisible()

	const email = await readEmail(user.email)
	invariant(email, 'Email not found')
	expect(email.subject).toMatch(/password reset/i)
	expect(email.to).toBe(user.email)
	expect(email.from).toBe('PD Local <hello@pdlocal.org>')
	const codeMatch = email.text.match(CODE_REGEX)
	const code = codeMatch?.groups?.code
	invariant(code, 'Reset Password code not found')
	await page.getByRole('textbox', { name: /code/i }).fill(code)
	await page.getByRole('button', { name: /submit/i }).click()

	await expect(page).toHaveURL(`/reset-password`)
})

// #28: the Terms of Service and Privacy Policy open in a dialog over the
// signup form, so following them doesn't lose what's been typed.
async function checkPolicyDialogsKeepTheForm(page: Page) {
	const firstName = page.getByRole('textbox', { name: /^first name/i })
	const zipCode = page.getByRole('textbox', { name: /^zip code/i })
	const agree = page.getByRole('checkbox', {
		name: /do you agree to our terms of service and privacy policy/i,
	})
	await firstName.fill('Dorothea')
	await zipCode.fill('94103')

	for (const [name, heading, close] of [
		['Terms of Service', /not medical advice/i, 'button'],
		['Privacy Policy', /what we collect/i, 'escape'],
	] as const) {
		const opener = page.getByRole('button', { name, exact: true })
		await opener.click()
		const dialog = page.getByRole('dialog', { name })
		await expect(dialog).toBeVisible()
		await expect(dialog.getByRole('heading', { name: heading })).toBeVisible()
		// Inside the dialog, links to other pages are plain text.
		await expect(
			dialog.getByRole('link', { name: /support page/i }),
		).toHaveCount(0)
		if (close === 'button') {
			await dialog.getByRole('button', { name: 'Close' }).click()
		} else {
			await page.keyboard.press('Escape')
		}
		await expect(dialog).toBeHidden()
		await expect(opener).toBeFocused()
	}

	// Still on the form, nothing lost, and opening a document didn't tick the box.
	await expect(firstName).toHaveValue('Dorothea')
	await expect(zipCode).toHaveValue('94103')
	await expect(agree).not.toBeChecked()
}

test('the policies open in a dialog without losing the email signup form', async ({
	page,
	navigate,
	getOnboardingData,
}) => {
	const onboardingData = getOnboardingData()

	await navigate('/signup')
	await page.getByRole('textbox', { name: /email/i }).fill(onboardingData.email)
	await page.getByRole('button', { name: /submit/i }).click()
	await expect(page.getByText(/check your email/i)).toBeVisible()

	const email = await readEmail(onboardingData.email)
	invariant(email, 'Email not found')
	const code = email.text.match(CODE_REGEX)?.groups?.code
	invariant(code, 'Onboarding code not found')
	await page.getByRole('textbox', { name: /code/i }).fill(code)
	await page.getByRole('button', { name: /submit/i }).click()
	await expect(page).toHaveURL(`/onboarding`)
	await page.waitForLoadState('networkidle') // ensure js is fully loaded.

	await checkPolicyDialogsKeepTheForm(page)
	await expect(page).toHaveURL(`/onboarding`)
})

test('the policies open in a dialog without losing the Google signup form', async ({
	page,
	navigate,
	prepareGoogleUser,
}) => {
	await prepareGoogleUser()
	await navigate('/signup')
	await page.getByRole('button', { name: /sign up with google/i }).click()
	await expect(page).toHaveURL(/\/onboarding\/google/)
	await page.waitForLoadState('networkidle') // ensure js is fully loaded.

	await checkPolicyDialogsKeepTheForm(page)
	await expect(page).toHaveURL(/\/onboarding\/google/)
})
