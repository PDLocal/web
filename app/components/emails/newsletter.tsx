import * as E from '@react-email/components'
import { EmailShell } from './email-shell.tsx'

// General "what's new at PD Local" newsletter, sent as a Resend broadcast
// (see other/send-newsletter.ts). Real content authoring doesn't exist yet —
// body is a plain string for now. title/subtitle/firstName are optional and
// collapse when absent.
export function Newsletter({
	firstName,
	title,
	subtitle,
	body,
}: {
	firstName?: string
	title?: string
	subtitle?: string
	body?: string
}) {
	return (
		<EmailShell previewText={subtitle ?? title ?? 'PD Local newsletter'}>
			{title ? (
				<E.Text
					style={{ fontSize: '20px', fontWeight: 700, margin: '0 0 8px' }}
				>
					{title}
				</E.Text>
			) : null}
			{subtitle ? (
				<E.Text
					style={{ fontSize: '14px', color: '#71717a', margin: '0 0 16px' }}
				>
					{subtitle}
				</E.Text>
			) : null}
			{firstName ? (
				<E.Text style={{ margin: '0 0 16px' }}>Hi {firstName},</E.Text>
			) : null}
			{body ? (
				<E.Text style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{body}</E.Text>
			) : null}
		</EmailShell>
	)
}

export default function NewsletterPreview() {
	return (
		<Newsletter
			firstName="Sam"
			title="What's new at PD Local"
			subtitle="An occasional update, not a drip campaign"
			body="This is placeholder newsletter body text. Real authoring/content tooling comes later — for now this just proves the send mechanics work end to end."
		/>
	)
}
