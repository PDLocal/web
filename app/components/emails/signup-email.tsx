import * as E from '@react-email/components'
import { EmailShell } from './email-shell.tsx'

export function SignupEmail({
	onboardingUrl = 'https://pdlocal.org/onboarding',
	otp = 'ABC123',
}: {
	onboardingUrl?: string
	otp?: string
}) {
	return (
		<EmailShell previewText={`Your PD Local code: ${otp}`}>
			<E.Text style={{ fontSize: '20px', fontWeight: 700, margin: '0 0 16px' }}>
				Welcome to PD Local
			</E.Text>
			<E.Text style={{ margin: '0 0 16px' }}>
				Thanks for signing up. Here's your verification code:{' '}
				<strong style={{ fontSize: '20px', letterSpacing: '0.05em' }}>
					{otp}
				</strong>
			</E.Text>
			<E.Text style={{ margin: '0 0 8px' }}>
				Or click the link below to finish setting up your account:
			</E.Text>
			<E.Link href={onboardingUrl}>{onboardingUrl}</E.Link>
		</EmailShell>
	)
}

export default SignupEmail
