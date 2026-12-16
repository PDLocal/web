import { Img } from 'openimg/react'
import { useRef } from 'react'
import { Form, Link, useNavigation } from 'react-router'
import { joinIntent } from '#app/routes/discover/search-schema.ts'
import {
	formatDistance,
	getCountryName,
	type DistanceUnit,
} from '#app/utils/location.ts'
import { cn, getGroupImgSrc } from '#app/utils/misc.tsx'
import { isGroupMember, useUser } from '#app/utils/user.ts'
import { Button } from './ui/button.tsx'
import { Dialog } from './ui/dialog.tsx'
import { StatusButton } from './ui/status-button.tsx'

/** What a group card shows: see `toGroupCard` in group-search.server.ts. */
export type GroupCardData = {
	id: string
	name: string
	description: string | null
	postalCode: string
	country: string
	memberCount: number
	distanceKm: number
	startedDisplay: string
	image: { objectKey: string; altText: string | null } | null
}

/**
 * A group found near someone (#7, #33): name, distance and members. The whole
 * card opens a details dialog that has the Join button (#43).
 *
 * The group's name is the card's one control: a button whose ::after
 * stretches over the card, so a click anywhere on it opens the dialog, while
 * keyboard and screen reader users meet a single button named after the
 * group. The dialog itself sits outside the button.
 */
export function GroupCard({
	group,
	unit,
}: {
	group: GroupCardData
	unit: DistanceUnit
}) {
	const user = useUser()
	const isMember = isGroupMember(user, group.id)
	const members = `${group.memberCount} ${group.memberCount === 1 ? 'member' : 'members'}`
	const dialogRef = useRef<HTMLDialogElement>(null)

	return (
		<article className="bg-muted hover:ring-primary has-focus-visible:ring-ring relative flex flex-col gap-4 rounded-3xl p-5 transition-shadow hover:ring-2 has-focus-visible:ring-2 has-focus-visible:ring-offset-2 sm:flex-row sm:items-center">
			<GroupImage group={group} className="size-24 shrink-0 rounded-2xl" />
			<div className="flex-1">
				<h3 className="text-h5 break-words">
					<button
						type="button"
						aria-haspopup="dialog"
						onClick={() => dialogRef.current?.showModal()}
						className="cursor-pointer text-left break-words after:absolute after:inset-0 after:rounded-3xl focus-visible:outline-none"
					>
						{group.name}
					</button>
				</h3>
				<p className="text-body-sm text-muted-foreground mt-1">
					{formatDistance(group.distanceKm, unit)} away · {members}
				</p>
			</div>
			<Dialog ref={dialogRef} title={group.name}>
				{/* Only a real photo here: a placeholder would push Join off screen. */}
				{group.image ? (
					<GroupImage
						group={group}
						className="mb-6 aspect-video w-full rounded-2xl"
						large
					/>
				) : null}
				<p className="text-body-md break-words whitespace-pre-line">
					{group.description || 'No description yet.'}
				</p>
				<dl className="mt-6 grid gap-3 sm:grid-cols-2">
					<Detail label="Where">
						{group.postalCode}, {getCountryName(group.country)}
					</Detail>
					<Detail label="Distance">
						{formatDistance(group.distanceKm, unit)}
					</Detail>
					<Detail label="Members">{members}</Detail>
					<Detail label="Started">{group.startedDisplay}</Detail>
				</dl>
				<div className="mt-8">
					{isMember ? (
						<Button asChild size="lg" className="min-h-14 w-full text-lg">
							<Link to={`/groups/${group.id}`}>
								You're a member: go to the group page
							</Link>
						</Button>
					) : (
						<JoinButton groupId={group.id} />
					)}
				</div>
			</Dialog>
		</article>
	)
}

function JoinButton({ groupId }: { groupId: string }) {
	const navigation = useNavigation()
	const isJoining =
		navigation.state !== 'idle' &&
		navigation.formAction === '/discover' &&
		navigation.formData?.get('groupId') === groupId
	return (
		// Joining always goes through /discover's action, wherever the card is.
		<Form method="POST" action="/discover">
			<input type="hidden" name="intent" value={joinIntent} />
			<input type="hidden" name="groupId" value={groupId} />
			<StatusButton
				type="submit"
				size="lg"
				className="min-h-14 w-full text-lg"
				status={isJoining ? 'pending' : 'idle'}
				disabled={isJoining}
			>
				Join this group
			</StatusButton>
		</Form>
	)
}

function Detail({
	label,
	children,
}: {
	label: string
	children: React.ReactNode
}) {
	return (
		<div>
			<dt className="text-body-sm text-muted-foreground">{label}</dt>
			<dd className="text-body-md">{children}</dd>
		</div>
	)
}

function GroupImage({
	group,
	className,
	large = false,
}: {
	group: GroupCardData
	className?: string
	large?: boolean
}) {
	if (!group.image) {
		// Decorative: the group's name is right next to it.
		return (
			<div
				aria-hidden
				className={cn(
					'bg-primary/15 text-primary flex items-center justify-center text-3xl font-bold',
					className,
				)}
			>
				{group.name.charAt(0).toUpperCase()}
			</div>
		)
	}
	return (
		<Img
			src={getGroupImgSrc(group.image.objectKey)}
			alt={group.image.altText ?? ''}
			className={cn('object-cover', className)}
			width={large ? 1280 : 192}
			height={large ? 720 : 192}
		/>
	)
}
