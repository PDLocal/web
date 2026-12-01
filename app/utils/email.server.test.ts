import { afterEach, expect, test, vi } from 'vitest'
import { consoleError } from '#tests/setup/setup-test-env.ts'
import { sendEmail } from './email.server.ts'

afterEach(() => {
	vi.unstubAllEnvs()
})

test('fails closed in production when RESEND_API_KEY is unset', async () => {
	consoleError.mockImplementation(() => {})
	vi.stubEnv('NODE_ENV', 'production')
	vi.stubEnv('RESEND_API_KEY', '')
	vi.stubEnv('MOCKS', '')

	const result = await sendEmail({
		to: 'test@example.com',
		subject: 'Test',
		html: '<p>hi</p>',
		text: 'hi',
	})

	expect(result.status).toBe('error')
})

test('mocks a successful send outside production when RESEND_API_KEY is unset', async () => {
	consoleError.mockImplementation(() => {})
	vi.stubEnv('NODE_ENV', 'test')
	vi.stubEnv('RESEND_API_KEY', '')
	vi.stubEnv('MOCKS', '')

	const result = await sendEmail({
		to: 'test@example.com',
		subject: 'Test',
		html: '<p>hi</p>',
		text: 'hi',
	})

	expect(result.status).toBe('success')
})
