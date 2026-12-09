import { parseWithZod } from '@conform-to/zod'
import { data, type ActionFunctionArgs } from 'react-router'
import { WaitlistWelcomeEmail } from '#app/components/emails/waitlist-welcome-email.tsx'
import { prisma } from '#app/utils/db.server.ts'
import { sendEmail, upsertResendContact } from '#app/utils/email.server.ts'
import { checkHoneypot } from '#app/utils/honeypot.server.ts'
import { createToastHeaders } from '#app/utils/toast.server.ts'
import { verifyTurnstile } from '#app/utils/turnstile.server.ts'
import { ContactSchema } from './waitlist-schema.ts'

// sendEmail/upsertResendContact don't throw on a Resend API error (e.g. an
// unverified domain) — they resolve with `{ status: 'error' }` so route
// actions that await them can show a form error. The calls below are
// fire-and-forget, so without this, that kind of failure would vanish with
// no log anywhere.
function reportFailure(label: string) {
	return (result: { status: 'success' | 'error'; error?: unknown }) => {
		if (result.status === 'error') {
			console.error(`${label} failed:`, result.error)
		}
	}
}

export async function action({ request }: ActionFunctionArgs) {
	const formData = await request.formData()
	await checkHoneypot(formData)
	await verifyTurnstile(formData, request)
	const submission = parseWithZod(formData, { schema: ContactSchema })

	if (submission.status !== 'success') {
		return data(
			{ result: submission.reply() },
			{ status: submission.status === 'error' ? 400 : 200 },
		)
	}

	const { email, firstName, lastName } = submission.value
	const segmentId = process.env.RESEND_NEWSLETTER_SEGMENT ?? ''

	const existingContact = await prisma.contact.findUnique({
		where: { email },
	})

	if (existingContact) {
		await prisma.contact.update({
			where: { email },
			data: { firstName, lastName },
		})
		void upsertResendContact({ email, firstName, lastName, segmentId }).then(
			reportFailure('Resend upsert'),
			(e) => console.error('Resend upsert failed:', e),
		)
		const toastHeaders = await createToastHeaders({
			title: `Welcome back, ${firstName}!`,
			description: `Your email was already on the list — we updated your name.`,
			type: 'success',
		})
		return data({ result: submission.reply() }, { headers: toastHeaders })
	}

	await prisma.contact.create({ data: { email, firstName, lastName } })
	void upsertResendContact({ email, firstName, lastName, segmentId }).then(
		reportFailure('Resend upsert'),
		(e) => console.error('Resend upsert failed:', e),
	)
	void sendEmail({
		from: 'PD Local <info+news@pdlocal.org>',
		to: email,
		subject: `You're on the PD Local waitlist`,
		react: <WaitlistWelcomeEmail firstName={firstName} />,
	}).then(reportFailure('Waitlist welcome email'), (e) =>
		console.error('Waitlist welcome email failed:', e),
	)

	const toastHeaders = await createToastHeaders({
		title: `You're on the list, ${firstName}!`,
		description: `We'll let you know the moment PD Local opens.`,
		type: 'success',
	})
	return data({ result: submission.reply() }, { headers: toastHeaders })
}
