import { http, HttpResponse } from 'msw'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { server } from '#tests/mocks/index.ts'
import { consoleError } from '#tests/setup/setup-test-env.ts'
import { verifyTurnstile } from './turnstile.server.ts'

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

function makeFormData(fields: Record<string, string> = {}) {
	const formData = new FormData()
	for (const [key, value] of Object.entries(fields)) formData.set(key, value)
	return formData
}

function makeRequest(headers: Record<string, string> = {}) {
	return new Request('http://localhost/', { headers })
}

afterEach(() => {
	vi.unstubAllEnvs()
})

describe('in test mode (the default bots never reach)', () => {
	test('is a no-op regardless of the submitted token', async () => {
		const fetchSpy = vi.spyOn(globalThis, 'fetch')

		await expect(
			verifyTurnstile(makeFormData(), makeRequest()),
		).resolves.toBeUndefined()

		expect(fetchSpy).not.toHaveBeenCalled()
	})
})

// This is the actual anti-bot gate: mirrors production by forcing the code
// past the `NODE_ENV === 'test'` bypass above, since bots never run in test
// mode — if this path silently stops rejecting bad tokens, the bot campaign
// that motivated adding Turnstile in the first place comes right back.
describe('verification (as it runs in production)', () => {
	beforeEach(() => {
		vi.stubEnv('NODE_ENV', 'production')
		vi.stubEnv('TURNSTILE_SECRET_KEY', 'test-secret-key')
	})

	test('rejects a submission with no token at all', async () => {
		consoleError.mockImplementation(() => {})
		const fetchSpy = vi.spyOn(globalThis, 'fetch')

		await expect(
			verifyTurnstile(makeFormData(), makeRequest()),
		).rejects.toMatchObject({ status: 400 })

		expect(fetchSpy).not.toHaveBeenCalled()
	})

	test('rejects an absurdly long token without calling Cloudflare', async () => {
		consoleError.mockImplementation(() => {})
		const fetchSpy = vi.spyOn(globalThis, 'fetch')

		await expect(
			verifyTurnstile(
				makeFormData({ 'cf-turnstile-response': 'x'.repeat(2049) }),
				makeRequest(),
			),
		).rejects.toMatchObject({ status: 400 })

		expect(fetchSpy).not.toHaveBeenCalled()
	})

	test('rejects when Cloudflare says the token failed verification', async () => {
		consoleError.mockImplementation(() => {})
		server.use(
			http.post(VERIFY_URL, () =>
				HttpResponse.json({
					success: false,
					'error-codes': ['invalid-input-response'],
				}),
			),
		)

		await expect(
			verifyTurnstile(
				makeFormData({ 'cf-turnstile-response': 'a-bad-token' }),
				makeRequest(),
			),
		).rejects.toMatchObject({ status: 400 })
	})

	test('accepts a token Cloudflare confirms as valid, forwarding the client IP', async () => {
		let captured: URLSearchParams | undefined
		server.use(
			http.post(VERIFY_URL, async ({ request }) => {
				captured = new URLSearchParams(await request.text())
				return HttpResponse.json({ success: true })
			}),
		)

		await expect(
			verifyTurnstile(
				makeFormData({ 'cf-turnstile-response': 'a-good-token' }),
				makeRequest({ 'fly-client-ip': '203.0.113.5' }),
			),
		).resolves.toBeUndefined()

		expect(captured?.get('secret')).toBe('test-secret-key')
		expect(captured?.get('response')).toBe('a-good-token')
		expect(captured?.get('remoteip')).toBe('203.0.113.5')
	})
})
