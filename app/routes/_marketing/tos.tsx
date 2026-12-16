import { TermsOfServiceContent } from '#app/components/legal/terms-of-service.tsx'
import { type Route } from './+types/tos.ts'

export const meta: Route.MetaFunction = () => [
	{ title: 'Terms of Service | PD Local' },
	{
		name: 'description',
		content: 'The ground rules for using PD Local, in plain language.',
	},
]

export default function TermsOfServiceRoute() {
	return (
		<main className="container max-w-3xl py-16">
			<h1 className="text-h2">Terms of Service</h1>
			<TermsOfServiceContent />
		</main>
	)
}
