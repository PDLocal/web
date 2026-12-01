import * as E from '@react-email/components'
import { type ReactNode } from 'react'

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
					<E.Text
						style={{
							fontSize: '13px',
							fontWeight: 700,
							color: '#0f766e',
							letterSpacing: '0.04em',
							textTransform: 'uppercase',
							margin: '0 0 24px',
						}}
					>
						PD Local
					</E.Text>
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
