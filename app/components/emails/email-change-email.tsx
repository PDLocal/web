import * as E from '@react-email/components'
import { EmailShell } from './email-shell.tsx'

export function EmailChangeEmail({
	verifyUrl = 'https://pdlocal.org/verify',
	otp = 'ABC123',
}: {
	verifyUrl?: string
	otp?: string
}) {
	return (
		<EmailShell previewText={`Your PD Local email change code: ${otp}`}>
			<E.Text style={{ fontSize: '20px', fontWeight: 700, margin: '0 0 16px' }}>
				Confirm your new email
			</E.Text>
			<E.Text style={{ margin: '0 0 16px' }}>
				Here's your verification code:{' '}
				<strong style={{ fontSize: '20px', letterSpacing: '0.05em' }}>
					{otp}
				</strong>{' '}
				— use it to confirm this as your new PD Local email address.
			</E.Text>
			<E.Text style={{ margin: '0 0 8px' }}>Or click the link below:</E.Text>
			<E.Link href={verifyUrl}>{verifyUrl}</E.Link>
		</EmailShell>
	)
}

export default EmailChangeEmail
