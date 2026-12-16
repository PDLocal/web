import * as React from 'react'
import { CheckboxField } from '#app/components/forms.tsx'
import { Dialog } from '#app/components/ui/dialog.tsx'
import { LegalDocInDialog } from './legal-doc.tsx'
import { PrivacyPolicyContent } from './privacy-policy.tsx'
import { TermsOfServiceContent } from './terms-of-service.tsx'

type CheckboxFieldProps = React.ComponentProps<typeof CheckboxField>

/**
 * The "Do you agree to our Terms of Service and Privacy Policy?" checkbox on
 * the signup forms. The two documents open in a dialog over the form rather
 * than a new page or tab, so nothing typed is lost and nobody has to find
 * their way back (#28).
 *
 * The dialogs render after the checkbox, not inside its <label>: there they
 * would become part of the checkbox's name, and a click inside one would tick
 * the box. A button inside a label doesn't tick it.
 */
export function AgreeToPoliciesField({
	buttonProps,
	errors,
}: Pick<CheckboxFieldProps, 'buttonProps' | 'errors'>) {
	const termsRef = React.useRef<HTMLDialogElement>(null)
	const privacyRef = React.useRef<HTMLDialogElement>(null)

	return (
		<>
			<CheckboxField
				labelProps={{
					htmlFor: buttonProps.id,
					children: (
						<>
							Do you agree to our{' '}
							<PolicyButton onClick={() => termsRef.current?.showModal()}>
								Terms of Service
							</PolicyButton>{' '}
							and{' '}
							<PolicyButton onClick={() => privacyRef.current?.showModal()}>
								Privacy Policy
							</PolicyButton>
							?
						</>
					),
				}}
				buttonProps={buttonProps}
				errors={errors}
			/>
			<Dialog ref={termsRef} title="Terms of Service">
				<LegalDocInDialog>
					<TermsOfServiceContent />
				</LegalDocInDialog>
			</Dialog>
			<Dialog ref={privacyRef} title="Privacy Policy">
				<LegalDocInDialog>
					<PrivacyPolicyContent />
				</LegalDocInDialog>
			</Dialog>
		</>
	)
}

function PolicyButton({
	onClick,
	children,
}: {
	onClick: () => void
	children: React.ReactNode
}) {
	return (
		<button
			type="button"
			// Looks like the text link it replaces; it opens a dialog, not a page.
			className="link focus-visible:ring-ring cursor-pointer rounded-sm focus-visible:ring-2 focus-visible:outline-none"
			aria-haspopup="dialog"
			onClick={onClick}
		>
			{children}
		</button>
	)
}
