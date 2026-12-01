import * as E from '@react-email/components'
import { type ReactNode } from 'react'

// A stable (non-fingerprinted) public path, not app/assets' Vite-bundled
// one — email images are fetched live whenever a recipient opens the mail,
// possibly long after a later deploy changes a fingerprinted asset's URL.
// A real hosted URL also sidesteps Gmail stripping inline data: URIs out of
// HTML email, which an earlier base64-embedded version of this logo hit.
const LOGO_URL = 'https://pdlocal.org/favicons/android-chrome-192x192.png'

export function EmailShell({
	children,
	previewText,
}: {
	children: ReactNode
	previewText?: string
}) {
	return (
		<E.Html lang="en" dir="ltr">
			<E.Head />
			{previewText ? <E.Preview>{previewText}</E.Preview> : null}
			<E.Body style={{ backgroundColor: '#f4f4f5', fontFamily: 'sans-serif' }}>
				<E.Container
					style={{
						backgroundColor: '#ffffff',
						margin: '0 auto',
						padding: '32px 24px',
						maxWidth: '480px',
					}}
				>
					<E.Row style={{ margin: '0 0 24px' }}>
						<E.Column style={{ width: '28px' }}>
							<E.Img
								src={LOGO_URL}
								width="24"
								height="24"
								alt="PD Local"
								style={{ borderRadius: '6px', display: 'block' }}
							/>
						</E.Column>
						<E.Column>
							<E.Text
								style={{
									fontSize: '14px',
									fontWeight: 700,
									color: '#0f766e',
									margin: 0,
									paddingLeft: '8px',
								}}
							>
								PD Local
							</E.Text>
						</E.Column>
					</E.Row>
					{children}
					<E.Hr style={{ margin: '32px 0', borderColor: '#e4e4e7' }} />
					<E.Text style={{ fontSize: '12px', color: '#71717a', margin: 0 }}>
						PD Local is free to use, always — supported by donations and grants,
						never ads.
					</E.Text>
				</E.Container>
			</E.Body>
		</E.Html>
	)
}

export default function EmailShellPreview() {
	return <EmailShell previewText="Preview">Email content goes here.</EmailShell>
}
