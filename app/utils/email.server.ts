import { render } from '@react-email/components'
import { type ReactElement } from 'react'
import { z } from 'zod'

const resendErrorSchema = z.union([
	z.object({
		name: z.string(),
		message: z.string(),
		statusCode: z.number(),
	}),
	z.object({
		name: z.literal('UnknownError'),
		message: z.literal('Unknown Error'),
		statusCode: z.literal(500),
		cause: z.any(),
	}),
])
type ResendError = z.infer<typeof resendErrorSchema>

const resendSuccessSchema = z.object({
	id: z.string(),
})

export async function sendEmail({
	react,
	...options
}: {
	to: string
	subject: string
} & (
	| { html: string; text: string; react?: never }
	| { react: ReactElement; html?: never; text?: never }
)) {
	// TODO: must match a Resend-verified sending domain before real sends work
	const from = 'hello@pdlocal.org'

	const email = {
		from,
		...options,
		...(react ? await renderReactEmail(react) : null),
	}

	if (!process.env.RESEND_API_KEY && !process.env.MOCKS) {
		console.error(`RESEND_API_KEY not set and we're not in mocks mode.`)
		console.error(
			`To send emails, set the RESEND_API_KEY environment variable.`,
		)
		console.error(`Would have sent the following email:`, JSON.stringify(email))

		// Outside production this is a convenient no-op for local dev without
		// Resend configured. In production it must fail loudly instead of
		// pretending to have sent a verification/reset email the user never
		// gets — that leaves them stuck with no way to finish signing up and
		// no visible error anywhere.
		if (process.env.NODE_ENV !== 'production') {
			return {
				status: 'success',
				data: { id: 'mocked' },
			} as const
		}

		return {
			status: 'error',
			error: {
				name: 'MissingApiKeyError',
				message: 'Email service is not configured (RESEND_API_KEY unset).',
				statusCode: 500,
			},
		} as const
	}

	const response = await fetch('https://api.resend.com/emails', {
		method: 'POST',
		body: JSON.stringify(email),
		headers: {
			Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
			'Content-Type': 'application/json',
		},
	})
	const data = await response.json()
	const parsedData = resendSuccessSchema.safeParse(data)

	if (response.ok && parsedData.success) {
		return {
			status: 'success',
			data: parsedData,
		} as const
	} else {
		const parseResult = resendErrorSchema.safeParse(data)
		if (parseResult.success) {
			return {
				status: 'error',
				error: parseResult.data,
			} as const
		} else {
			return {
				status: 'error',
				error: {
					name: 'UnknownError',
					message: 'Unknown Error',
					statusCode: 500,
					cause: data,
				} satisfies ResendError,
			} as const
		}
	}
}

export async function upsertResendContact({
	email,
	firstName,
	lastName,
}: {
	email: string
	firstName: string
	lastName?: string | null
}) {
	const audienceId = process.env.RESEND_AUDIENCE_ID

	// feel free to remove this condition once you've set up a Resend audience
	if ((!process.env.RESEND_API_KEY || !audienceId) && !process.env.MOCKS) {
		console.error(
			`RESEND_API_KEY or RESEND_AUDIENCE_ID not set and we're not in mocks mode.`,
		)
		console.error(
			`Would have upserted this Resend contact:`,
			JSON.stringify({ email, firstName, lastName }),
		)
		return {
			status: 'success',
			data: { id: 'mocked' },
		} as const
	}

	const response = await fetch(
		`https://api.resend.com/audiences/${audienceId}/contacts`,
		{
			method: 'POST',
			body: JSON.stringify({
				email,
				first_name: firstName,
				last_name: lastName,
				unsubscribed: false,
			}),
			headers: {
				Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
				'Content-Type': 'application/json',
			},
		},
	)
	const data = await response.json()
	const parsedData = resendSuccessSchema.safeParse(data)

	if (response.ok && parsedData.success) {
		return {
			status: 'success',
			data: parsedData,
		} as const
	} else {
		const parseResult = resendErrorSchema.safeParse(data)
		if (parseResult.success) {
			return {
				status: 'error',
				error: parseResult.data,
			} as const
		} else {
			return {
				status: 'error',
				error: {
					name: 'UnknownError',
					message: 'Unknown Error',
					statusCode: 500,
					cause: data,
				} satisfies ResendError,
			} as const
		}
	}
}

async function renderReactEmail(react: ReactElement) {
	const [html, text] = await Promise.all([
		render(react),
		render(react, { plainText: true }),
	])
	return { html, text }
}
