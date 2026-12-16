import * as React from 'react'
import { Link } from 'react-router'

/**
 * The legal documents render both as their own pages and inside a dialog on
 * the signup form. In the dialog their headings sit one level lower, under
 * the dialog's title, and links to other pages become plain text: following
 * one would leave the form, which the dialog is there to prevent.
 */
const InDialogContext = React.createContext(false)

export function LegalDocInDialog({ children }: { children: React.ReactNode }) {
	return <InDialogContext value={true}>{children}</InDialogContext>
}

export function DocHeading({ children }: { children: React.ReactNode }) {
	const Heading = React.use(InDialogContext) ? 'h3' : 'h2'
	return <Heading className="text-h4">{children}</Heading>
}

export function DocLink({
	to,
	children,
}: {
	to: string
	children: React.ReactNode
}) {
	if (React.use(InDialogContext)) return <>{children}</>
	return (
		<Link to={to} className="underline">
			{children}
		</Link>
	)
}
