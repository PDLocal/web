import { afterEach, expect, test, vi } from 'vitest'
import { consoleError } from '#tests/setup/setup-test-env.ts'
import { action } from './signup.tsx'

afterEach(() => {
	vi.unstubAllEnvs()
})

// Regression for #16: bots submitted /signup with real people's addresses,
// sending each a "Welcome to PD Local" email. Force the code past the test-mode
// Turnstile bypass and make sure a tokenless submission is rejected before any
// email goes out.
test('rejects a signup without a Turnstile token and sends no email', async () => {
	vi.stubEnv('NODE_ENV', 'production')
	vi.stubEnv('TURNSTILE_SECRET_KEY', 'test-secret-key')
	consoleError.mockImplementation(() => {})
	const fetchSpy = vi.spyOn(globalThis, 'fetch')

	const formData = new FormData()
	formData.set('email', 'victim@example.com')
	const request = new Request('http://localhost/signup', {
		method: 'POST',
		body: formData,
	})

	await expect(
		action({ request, params: {}, context: {} } as any),
	).rejects.toMatchObject({ status: 400 })
	expect(fetchSpy).not.toHaveBeenCalled()
})
