import * as E from '@react-email/components'
import { EmailShell } from './email-shell.tsx'

export function ForgotPasswordEmail({
	onboardingUrl = 'https://pdlocal.org/reset-password',
	otp = 'ABC123',
}: {
	onboardingUrl?: string
	otp?: string
}) {
	return (
		<EmailShell previewText={`Your PD Local password reset code: ${otp}`}>
			<E.Text style={{ fontSize: '20px', fontWeight: 700, margin: '0 0 16px' }}>
				Reset your password
			</E.Text>
			<E.Text style={{ margin: '0 0 16px' }}>
				We received a request to reset your PD Local password. Here's your
				verification code:{' '}
				<strong style={{ fontSize: '20px', letterSpacing: '0.05em' }}>
					{otp}
				</strong>
			</E.Text>
			<E.Text style={{ margin: '0 0 8px' }}>
				Or click the link below to choose a new password:
			</E.Text>
			<E.Link href={onboardingUrl}>{onboardingUrl}</E.Link>
			<E.Text
				style={{ margin: '16px 0 0', fontSize: '13px', color: '#71717a' }}
			>
				If you didn't request this, you can safely ignore this email.
			</E.Text>
		</EmailShell>
	)
}

export default ForgotPasswordEmail
