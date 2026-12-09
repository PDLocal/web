// Cloudflare Turnstile verification for the waitlist signup form, added
// after a bot campaign (random names/emails) kept submitting it — the
// honeypot alone didn't stop it since those bots render the form and
// correctly skip the hidden field.
const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

export async function verifyTurnstile(formData: FormData, request: Request) {
	// Vitest calls route actions directly without ever rendering the widget,
	// so there's no token to check — mirrors how the honeypot's
	// validFromFieldName is disabled in test mode. Also bypass during
	// Playwright e2e runs (same signal server/index.ts already uses to relax
	// rate limiting there): waiting on a real Cloudflare widget/network round
	// trip in e2e would be flaky, and the actual verification logic already
	// has full unit coverage in turnstile.server.test.ts against mocked
	// Cloudflare responses — e2e just needs the signup flow to work.
	if (process.env.NODE_ENV === 'test' || process.env.PLAYWRIGHT_TEST_BASE_URL)
		return

	const token = formData.get('cf-turnstile-response')
	if (
		typeof token !== 'string' ||
		!token ||
		// Cloudflare's own backend-integration guidance: a real token is never
		// anywhere near this long, so reject oversized input before spending a
		// network round trip on it.
		token.length > 2048
	) {
		console.error(
			'Turnstile: no cf-turnstile-response token in form submission',
		)
		throw new Response('Turnstile: missing token', { status: 400 })
	}

	const body = new URLSearchParams({
		secret: process.env.TURNSTILE_SECRET_KEY,
		response: token,
	})
	const ip = request.headers.get('fly-client-ip')
	if (ip) body.set('remoteip', ip)

	const response = await fetch(VERIFY_URL, {
		method: 'POST',
		body,
		signal: AbortSignal.timeout(10_000),
	})
	const result = (await response.json()) as {
		success: boolean
		'error-codes'?: string[]
	}

	if (!result.success) {
		console.error('Turnstile verification failed:', result['error-codes'])
		throw new Response('Turnstile: verification failed', { status: 400 })
	}
}
