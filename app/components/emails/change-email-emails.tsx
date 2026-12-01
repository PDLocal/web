import * as E from '@react-email/components'
import { EmailShell } from './email-shell.tsx'

export function EmailChangeEmail({
	verifyUrl,
	otp,
}: {
	verifyUrl: string
	otp: string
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

export function EmailChangeNoticeEmail({ userId }: { userId: string }) {
	return (
		<EmailShell previewText="Your PD Local email address was changed">
			<E.Text style={{ fontSize: '20px', fontWeight: 700, margin: '0 0 16px' }}>
				Your email address was changed
			</E.Text>
			<E.Text style={{ margin: '0 0 16px' }}>
				We're writing to let you know the email address on your PD Local account
				was just changed.
			</E.Text>
			<E.Text style={{ margin: '0 0 16px' }}>
				If you made this change, you can safely ignore this message. If you
				didn't, please contact us right away — your account may be compromised.
			</E.Text>
			<E.Text style={{ fontSize: '13px', color: '#71717a', margin: 0 }}>
				Account ID: {userId}
			</E.Text>
		</EmailShell>
	)
}
