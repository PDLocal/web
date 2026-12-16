import { expect, test } from '#tests/playwright-utils.ts'

// #28: the footer's Privacy and Terms links open the document in a dialog
// over the current page, but stay real links to /privacy and /tos.
test('the footer opens the policies in a dialog without leaving the page', async ({
	page,
	navigate,
}) => {
	// Not the home page: its Turnstile widget keeps the network from going idle.
	await navigate('/support')
	await page.waitForLoadState('networkidle') // ensure js is fully loaded.
	const footer = page.getByRole('navigation', { name: 'Legal' })

	for (const [linkName, title, path, heading] of [
		['Privacy', 'Privacy Policy', '/privacy', /what we collect/i],
		['Terms', 'Terms of Service', '/tos', /not medical advice/i],
	] as const) {
		const link = footer.getByRole('link', { name: linkName })
		await expect(link).toHaveAttribute('href', path)

		await link.click()
		const dialog = page.getByRole('dialog', { name: title })
		await expect(dialog).toBeVisible()
		await expect(dialog.getByRole('heading', { name: heading })).toBeVisible()
		await expect(page).toHaveURL('/support')

		await dialog.getByRole('button', { name: 'Close' }).click()
		await expect(dialog).toBeHidden()
		await expect(link).toBeFocused()
	}
})

test('the policy pages still work on their own', async ({ page, navigate }) => {
	await navigate('/tos')
	await expect(
		page.getByRole('heading', { level: 1, name: 'Terms of Service' }),
	).toBeVisible()
	await expect(
		page.getByRole('main').getByRole('link', { name: 'Privacy Policy' }),
	).toHaveAttribute('href', '/privacy')

	await navigate('/privacy')
	await expect(
		page.getByRole('heading', { level: 1, name: 'Privacy Policy' }),
	).toBeVisible()
})
