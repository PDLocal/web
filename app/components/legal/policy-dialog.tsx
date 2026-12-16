import type * as React from 'react'
import { Link } from 'react-router'
import { Dialog } from '#app/components/ui/dialog.tsx'
import { LegalDocInDialog } from './legal-doc.tsx'
import { PrivacyPolicyContent } from './privacy-policy.tsx'
import { TermsOfServiceContent } from './terms-of-service.tsx'

const policies = {
	terms: {
		title: 'Terms of Service',
		path: '/tos',
		Content: TermsOfServiceContent,
	},
	privacy: {
		title: 'Privacy Policy',
		path: '/privacy',
		Content: PrivacyPolicyContent,
	},
} as const

export type Policy = keyof typeof policies

/**
 * The Terms of Service or Privacy Policy in a dialog, so reading one doesn't
 * take anyone away from the page they're on (#28). The same text is at /tos
 * and /privacy.
 */
export function PolicyDialog({
	policy,
	...dialogProps
}: { policy: Policy } & Pick<
	React.ComponentProps<typeof Dialog>,
	'trigger' | 'ref'
>) {
	const { title, Content } = policies[policy]
	return (
		<Dialog title={title} {...dialogProps}>
			<LegalDocInDialog>
				<Content />
			</LegalDocInDialog>
		</Dialog>
	)
}

/**
 * A real link to /tos or /privacy that opens the document in a dialog on a
 * plain click. Before the page's JavaScript has loaded, and with a modifier
 * key (open in a new tab or window), it's an ordinary link to the page.
 */
export function PolicyLink({
	policy,
	children,
	className,
}: {
	policy: Policy
	children: React.ReactNode
	className?: string
}) {
	return (
		<PolicyDialog
			policy={policy}
			trigger={(open) => (
				<Link
					to={policies[policy].path}
					className={className}
					aria-haspopup="dialog"
					onClick={(event) => {
						if (
							event.button !== 0 ||
							event.metaKey ||
							event.ctrlKey ||
							event.shiftKey ||
							event.altKey
						) {
							return
						}
						event.preventDefault()
						open()
					}}
				>
					{children}
				</Link>
			)}
		/>
	)
}
