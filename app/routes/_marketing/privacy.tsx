import { PrivacyPolicyContent } from '#app/components/legal/privacy-policy.tsx'
import { type Route } from './+types/privacy.ts'

export const meta: Route.MetaFunction = () => [
	{ title: 'Privacy Policy | PD Local' },
	{
		name: 'description',
		content:
			'What PD Local collects, why, who helps us run the site, and your choices.',
	},
]

export default function PrivacyRoute() {
	return (
		<main className="container max-w-3xl py-16">
			<h1 className="text-h2">Privacy Policy</h1>
			<PrivacyPolicyContent />
		</main>
	)
}
