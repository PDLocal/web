import 'dotenv/config'
import { render } from '@react-email/components'
import { type ReactElement } from 'react'
import { Resend } from 'resend'

const resend = new Resend(process.env.RESEND_API_KEY)

export function resolveSegmentId(arg: string | undefined): string {
	const key = ((): string | null => {
		switch (arg) {
			case 'newsletter':
				return 'RESEND_NEWSLETTER_SEGMENT'
			case 'test':
				return 'RESEND_TEST_SEGMENT'
			default:
				return null
		}
	})()

	if (!key) {
		console.error('❌ Usage: npx tsx other/<script> test|newsletter')
		process.exit(1)
	}

	const id = process.env[key]
	if (!id) {
		console.error(`❌ ${key} is not set in .env`)
		process.exit(1)
	}

	return id
}

// Resend replaces this with the contact's first_name field at send time.
// The |there fallback is used when the contact has no first name stored.
export const FIRST_NAME_VAR = '{{{contact.first_name|there}}}'

export async function sendBroadcast(opts: {
	segmentId: string
	from: string
	subject: string
	react: ReactElement
	name?: string
}): Promise<string> {
	const [html, text] = await Promise.all([
		render(opts.react),
		render(opts.react, { plainText: true }),
	])

	const { data, error } = await resend.broadcasts.create({
		segmentId: opts.segmentId,
		from: opts.from,
		subject: opts.subject,
		html,
		text,
		name: opts.name,
	})
	if (error) throw error

	const { error: sendError } = await resend.broadcasts.send(data!.id)
	if (sendError) throw sendError

	return data!.id
}
