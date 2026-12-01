import * as E from '@react-email/components'
import { EmailShell } from './email-shell.tsx'

export function WaitlistWelcomeEmail({
	firstName = 'Sam',
}: {
	firstName?: string
}) {
	return (
		<EmailShell previewText="You're on the PD Local waitlist">
			<E.Text style={{ margin: '0 0 16px' }}>Hi {firstName},</E.Text>
			<E.Text style={{ margin: '0 0 16px' }}>
				You're on the PD Local waitlist. We're building a free place for people
				living with Parkinson's — and the people who care for them — to find
				real information, support, and each other.
			</E.Text>
			<E.Text style={{ margin: 0 }}>
				We'll let you know the moment things open up. In the meantime, if you
				ever just want to talk to a human, reply to this email.
			</E.Text>
		</EmailShell>
	)
}

export default WaitlistWelcomeEmail
