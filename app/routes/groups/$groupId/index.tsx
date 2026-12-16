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
import { getGroupImgSrc, getUserImgSrc } from '#app/utils/misc.tsx'
import { requireGroupMember } from '#app/utils/permissions.server.ts'
import { useLocationTerms } from '#app/utils/request-info.ts'
import { MEMBERSHIP_STATUS } from '#app/utils/user.ts'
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

	// Members' contact details are for the group's organizers only (#43).
	const members = membership.isOrganizer
		? await prisma.groupMembership.findMany({
				select: {
					isOrganizer: true,
					user: {
						select: {
							id: true,
							firstName: true,
							lastName: true,
							email: true,
							image: { select: { objectKey: true } },
						},
					},
				},
				where: { groupId: group.id, status: MEMBERSHIP_STATUS.approved },
				orderBy: [
					{ user: { lastName: 'asc' } },
					{ user: { firstName: 'asc' } },
				],
			})
		: null

	const { createdAt, updatedAt, ...rest } = group
	return {
		group: rest,
		members: members?.map(({ isOrganizer, user }) => ({
			id: user.id,
			firstName: user.firstName,
			lastName: user.lastName,
			email: user.email,
			imageObjectKey: user.image?.objectKey ?? null,
			isOrganizer,
		})),
		// Only organizers can edit the group (#11); the edit page checks too.
		canEdit: membership.isOrganizer,
		createdDisplay: createdAt.toLocaleDateString(),
		updatedDisplay: updatedAt.toLocaleDateString(),
	}
}

export default function GroupRoute({ loaderData }: Route.ComponentProps) {
	const { group, members, canEdit, createdDisplay, updatedDisplay } = loaderData
	const terms = useLocationTerms()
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
			{members ? <MemberList members={members} /> : null}
		</main>
	)
}

/**
 * Every approved member in a compact table, one per row (photo, first name,
 * last name, email), for organizers only
 * (#43). On a narrow screen the table scrolls sideways rather than squeezing.
 */
function MemberList({
	members,
}: {
	members: NonNullable<Route.ComponentProps['loaderData']['members']>
}) {
	return (
		<section aria-labelledby="members-heading" className="mt-12">
			<h2 id="members-heading" className="text-h4">
				Members ({members.length})
			</h2>
			<p className="text-body-sm text-muted-foreground mt-1">
				Only organizers can see this list.
			</p>
			<div className="mt-4 overflow-x-auto rounded-2xl border">
				<table className="text-body-sm w-full text-left">
					<thead className="bg-muted">
						<tr>
							<th scope="col" className="w-14 px-4 py-3">
								<span className="sr-only">Photo</span>
							</th>
							<th scope="col" className="px-4 py-3 font-semibold">
								First name
							</th>
							<th scope="col" className="px-4 py-3 font-semibold">
								Last name
							</th>
							<th scope="col" className="px-4 py-3 font-semibold">
								Email
							</th>
						</tr>
					</thead>
					<tbody>
						{members.map((member) => (
							<tr key={member.id} className="border-t">
								<td className="px-4 py-2">
									{/* Decorative: the name is in the same row. */}
									<img
										src={getUserImgSrc(member.imageObjectKey)}
										alt=""
										className="size-8 rounded-full object-cover"
										width={32}
										height={32}
										loading="lazy"
									/>
								</td>
								<th scope="row" className="px-4 py-2 font-normal">
									{member.firstName}
								</th>
								<td className="px-4 py-2">
									{member.lastName}
									{member.isOrganizer ? (
										<span className="text-muted-foreground"> (organizer)</span>
									) : null}
								</td>
								<td className="px-4 py-2">
									<a href={`mailto:${member.email}`} className="link">
										{member.email}
									</a>
								</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</section>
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
