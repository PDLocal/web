import * as E from '@react-email/components'
import { EmailShell } from './email-shell.tsx'

export function EmailChangeNoticeEmail({
	userId = 'cl123456789',
}: {
	userId?: string
}) {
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

export default EmailChangeNoticeEmail
