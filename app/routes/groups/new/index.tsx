import { type SEOHandle } from '@nasa-gcn/remix-seo'
import { Link } from 'react-router'
import { Button } from '#app/components/ui/button.tsx'
import { requireUserId } from '#app/utils/auth.server.ts'
import { type Route } from './+types/index.ts'

// Placeholder until the create-a-group flow (#33) is built. The find-a-group
// flow (#7) links here when no groups are found.

export const handle: SEOHandle = {
	getSitemapEntries: () => null,
}

export async function loader({ request }: Route.LoaderArgs) {
	await requireUserId(request)
	return null
}

export const meta: Route.MetaFunction = () => [
	{ title: 'Start a group | PD Local' },
]

export default function NewGroupRoute() {
	return (
		<main className="container max-w-2xl py-12">
			<h1 className="text-h2">Start a group</h1>
			<p className="text-body-md mt-6">
				Starting your own group is coming soon. We're building it now.
			</p>
			<Button asChild size="lg" variant="outline" className="mt-8 min-h-12">
				<Link to="/discover">Back to finding a group</Link>
			</Button>
		</main>
	)
}
