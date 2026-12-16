import { invariantResponse } from '@epic-web/invariant'
import { Img } from 'openimg/react'
import { Link } from 'react-router'
import { GeneralErrorBoundary } from '#app/components/error-boundary.tsx'
import { Button } from '#app/components/ui/button.tsx'
import { prisma } from '#app/utils/db.server.ts'
import {
	formatRadius,
	getCountryName,
	groupRadiusIn,
} from '#app/utils/location.ts'
import { getGroupImgSrc } from '#app/utils/misc.tsx'
import { requireGroupMember } from '#app/utils/permissions.server.ts'
import { useLocationTerms } from '#app/utils/request-info.ts'
import { type Route } from './+types/index.ts'

export async function loader({ request, params }: Route.LoaderArgs) {
	// A group that doesn't exist has no members, so it gets the same 403 as a
	// group you're not in. That way the response doesn't reveal which ids exist.
	const { membership } = await requireGroupMember(request, params.groupId)

	const group = await prisma.group.findUnique({
		select: {
			id: true,
			name: true,
			description: true,
			postalCode: true,
			country: true,
			radius: true,
			createdAt: true,
			updatedAt: true,
			image: { select: { objectKey: true, altText: true } },
		},
		where: { id: params.groupId },
	})
	invariantResponse(group, 'Group not found', { status: 404 })

	const { createdAt, updatedAt, ...rest } = group
	return {
		group: rest,
		// Only organizers can edit the group (#11); the edit page checks too.
		canEdit: membership.isOrganizer,
		createdDisplay: createdAt.toLocaleDateString(),
		updatedDisplay: updatedAt.toLocaleDateString(),
	}
}

export default function GroupRoute({ loaderData }: Route.ComponentProps) {
	const { group, canEdit, createdDisplay, updatedDisplay } = loaderData
	const terms = useLocationTerms()
	// For now this shows every field on the Group table (#30).
	const details = [
		{ label: 'Description', value: group.description || 'No description yet' },
		{
			label: terms.postalCodeLabel,
			value: `${group.postalCode}, ${getCountryName(group.country)}`,
		},
		{
			label: 'Radius',
			value: formatRadius(
				groupRadiusIn(group.radius, terms.distanceUnit),
				terms.distanceUnit,
			),
		},
		{ label: 'Created', value: createdDisplay },
		{ label: 'Last updated', value: updatedDisplay },
		{ label: 'Group ID', value: group.id },
	]

	return (
		<main className="container max-w-3xl py-12">
			{group.image ? (
				<Img
					src={getGroupImgSrc(group.image.objectKey)}
					alt={group.image.altText ?? `${group.name} group`}
					className="mb-8 aspect-video w-full rounded-3xl object-cover"
					width={1280}
					height={720}
				/>
			) : null}
			<div className="flex flex-wrap items-start justify-between gap-4">
				<h1 className="text-h2 break-words">{group.name}</h1>
				{canEdit ? (
					<Button asChild size="lg" className="min-h-12">
						<Link to="edit">Edit group</Link>
					</Button>
				) : null}
			</div>
			<dl className="bg-muted mt-8 grid gap-6 rounded-3xl p-8">
				{details.map(({ label, value }) => (
					<div key={label}>
						<dt className="text-body-sm text-muted-foreground">{label}</dt>
						<dd className="text-body-md break-words whitespace-pre-line">
							{value}
						</dd>
					</div>
				))}
			</dl>
		</main>
	)
}

export const meta: Route.MetaFunction = ({ data }) => [
	{ title: `${data?.group.name ?? 'Group'} | PD Local` },
]

export function ErrorBoundary() {
	return (
		<GeneralErrorBoundary
			statusHandlers={{
				403: () => (
					<div className="flex flex-col items-center gap-4 text-center">
						<h1>This page is only for members of the group.</h1>
						<Link to="/" className="text-body-md underline">
							Go to the home page
						</Link>
					</div>
				),
				404: () => <p>We couldn't find that group.</p>,
			}}
		/>
	)
}
