import { getFormProps, getInputProps, useForm } from '@conform-to/react'
import { getZodConstraint, parseWithZod } from '@conform-to/zod'
import { type SEOHandle } from '@nasa-gcn/remix-seo'
import { Img } from 'openimg/react'
import * as React from 'react'
import { flushSync } from 'react-dom'
import { Form, Link, useNavigation } from 'react-router'
import { useHydrated } from 'remix-utils/use-hydrated'
import { GeneralErrorBoundary } from '#app/components/error-boundary.tsx'
import { ErrorList } from '#app/components/forms.tsx'
import { Button } from '#app/components/ui/button.tsx'
import { Dialog } from '#app/components/ui/dialog.tsx'
import { StatusButton } from '#app/components/ui/status-button.tsx'
import {
	DEFAULT_RADIUS,
	formatDistance,
	formatRadius,
	getCountryName,
	RADIUS_OPTIONS,
	type DistanceUnit,
} from '#app/utils/location.ts'
import { cn, getGroupImgSrc } from '#app/utils/misc.tsx'
import { useLocationTerms } from '#app/utils/request-info.ts'
import { isGroupMember, useUser } from '#app/utils/user.ts'
import { type Route } from './+types/index.ts'
import {
	createSearchSchema,
	joinIntent,
	searchIntent,
	type SearchFrom,
} from './search-schema.ts'

export { action, loader } from './index.server.ts'

export const handle: SEOHandle = {
	getSitemapEntries: () => null,
}

export const meta: Route.MetaFunction = () => [
	{ title: 'Discover local groups | PD Local' },
]

type Search = NonNullable<Route.ComponentProps['actionData']>['search']
type FoundGroup = NonNullable<Search>['groups'][number]

export default function DiscoverRoute({
	loaderData,
	actionData,
}: Route.ComponentProps) {
	const search = actionData?.search ?? null
	return (
		<main className="container max-w-3xl py-12">
			<h1 className="text-h2">Discover local groups</h1>
			<p className="text-body-md text-muted-foreground mt-4">
				Find a Parkinson's group that meets near you.
			</p>
			<SearchForm
				homePostalCode={loaderData.homePostalCode}
				lastResult={actionData?.result}
				lastSearch={search}
			/>
			{search ? <Results key={search.id} search={search} /> : null}
		</main>
	)
}

/** A large radio option: the whole card is the click target. */
function RadioCard({
	children,
	description,
	className,
	...inputProps
}: React.ComponentProps<'input'> & { description?: React.ReactNode }) {
	return (
		<label
			className={cn(
				'border-input has-checked:border-primary has-checked:bg-primary/10 has-focus-visible:ring-ring flex min-h-14 cursor-pointer items-start gap-4 rounded-xl border-2 p-4 has-focus-visible:ring-2 has-focus-visible:ring-offset-2 has-disabled:cursor-not-allowed has-disabled:opacity-60',
				className,
			)}
		>
			<input
				type="radio"
				className="accent-primary mt-1 size-6 shrink-0"
				{...inputProps}
			/>
			<span className="flex flex-col gap-1">
				<span className="text-body-md font-semibold">{children}</span>
				{description ? (
					<span className="text-body-sm text-muted-foreground">
						{description}
					</span>
				) : null}
			</span>
		</label>
	)
}

function SearchForm({
	homePostalCode,
	lastResult,
	lastSearch,
}: {
	homePostalCode: string | null
	/** The results on screen, if any: "How far?" shows their radius. */
	lastSearch: Search
	lastResult: Route.ComponentProps['actionData'] extends infer T
		? T extends { result: infer R }
			? R
			: undefined
		: undefined
}) {
	const terms = useLocationTerms()
	const unit = terms.distanceUnit
	const schema = createSearchSchema(unit)
	const hydrated = useHydrated()
	const navigation = useNavigation()
	const isSearching =
		navigation.state !== 'idle' &&
		navigation.formData?.get('intent') === searchIntent

	const [from, setFrom] = React.useState<SearchFrom>(
		homePostalCode ? 'home' : 'code',
	)
	// "How far?" keeps the user's choice, and follows new results when they
	// arrive, so it matches the results even after "Look within 20 miles".
	// (Adjusting state during render: https://react.dev/learn/you-might-not-need-an-effect)
	const [selectedRadius, setSelectedRadius] = React.useState(
		lastSearch?.radius ?? DEFAULT_RADIUS[unit],
	)
	const [shownSearchId, setShownSearchId] = React.useState(lastSearch?.id)
	if (lastSearch && lastSearch.id !== shownSearchId) {
		setShownSearchId(lastSearch.id)
		setSelectedRadius(lastSearch.radius)
	}
	const [locating, setLocating] = React.useState(false)
	const [locationError, setLocationError] = React.useState<string | null>(null)
	const formRef = React.useRef<HTMLFormElement>(null)
	const codeRef = React.useRef<HTMLInputElement>(null)
	const latitudeRef = React.useRef<HTMLInputElement>(null)
	const longitudeRef = React.useRef<HTMLInputElement>(null)
	// True once the browser has just given us coordinates for this submit.
	const haveFreshPosition = React.useRef(false)

	const [form, fields] = useForm({
		id: 'discover-search',
		constraint: getZodConstraint(schema),
		lastResult,
		shouldValidate: 'onSubmit',
		onValidate({ formData }) {
			return parseWithZod(formData, { schema })
		},
	})
	const formProps = getFormProps(form)

	function locateThenSubmit() {
		setLocationError(null)
		if (!('geolocation' in navigator)) {
			fallBackToCode(
				"Your browser can't share your location. Search by code instead.",
			)
			return
		}
		setLocating(true)
		navigator.geolocation.getCurrentPosition(
			(position) => {
				setLocating(false)
				// Round to about 1 km: plenty for a search, and no more precise
				// than it needs to be.
				latitudeRef.current!.value = position.coords.latitude.toFixed(2)
				longitudeRef.current!.value = position.coords.longitude.toFixed(2)
				haveFreshPosition.current = true
				formRef.current?.requestSubmit()
			},
			(error) => {
				setLocating(false)
				fallBackToCode(
					error.code === error.PERMISSION_DENIED
						? `You didn't allow PD Local to see your location. That's fine: enter a ${terms.postalCodeNoun} instead.`
						: `We couldn't get your location. Enter a ${terms.postalCodeNoun} instead.`,
				)
			},
			{ timeout: 15_000, maximumAge: 5 * 60_000 },
		)
	}

	function fallBackToCode(message: string) {
		flushSync(() => {
			setLocationError(message)
			setFrom('code')
		})
		codeRef.current?.focus()
	}

	return (
		<Form
			method="POST"
			ref={formRef}
			className="mt-10 flex flex-col gap-10"
			{...formProps}
			onSubmit={(event) => {
				if (from === 'current' && !haveFreshPosition.current) {
					// Ask the browser for the location first, then submit again.
					event.preventDefault()
					locateThenSubmit()
					return
				}
				haveFreshPosition.current = false
				formProps.onSubmit(event)
			}}
		>
			<input type="hidden" name="intent" value={searchIntent} />
			<input type="hidden" name="latitude" ref={latitudeRef} />
			<input type="hidden" name="longitude" ref={longitudeRef} />

			<fieldset
				className="flex flex-col gap-3"
				aria-describedby={
					fields.from.errors?.length ? fields.from.errorId : undefined
				}
			>
				<legend className="text-h5 mb-4">Where should we look?</legend>
				<RadioCard
					name={fields.from.name}
					value="home"
					checked={from === 'home'}
					onChange={() => setFrom('home')}
					disabled={!homePostalCode}
					description={
						homePostalCode ? (
							`Near ${homePostalCode}`
						) : (
							<>
								You haven't added one yet.{' '}
								<Link to="/settings/profile" className="underline">
									Add your {terms.postalCodeNoun} in your profile
								</Link>
								.
							</>
						)
					}
				>
					My home location
				</RadioCard>
				<RadioCard
					name={fields.from.name}
					value="current"
					checked={from === 'current'}
					onChange={() => setFrom('current')}
					disabled={!hydrated}
					description={
						hydrated
							? "Your browser will ask if it's OK to share your location."
							: 'This needs JavaScript, which is still loading or turned off.'
					}
				>
					My current location
				</RadioCard>
				<div
					className={cn(
						'border-input has-checked:border-primary has-checked:bg-primary/10 rounded-xl border-2 p-4',
					)}
				>
					<label className="flex cursor-pointer items-start gap-4">
						<input
							type="radio"
							name={fields.from.name}
							value="code"
							checked={from === 'code'}
							onChange={() => setFrom('code')}
							className="accent-primary mt-1 size-6 shrink-0"
						/>
						<span className="text-body-md font-semibold">
							A {terms.postalCodeNoun}
						</span>
					</label>
					<div className="mt-3 pl-10">
						<label htmlFor={fields.code.id} className="sr-only">
							{terms.postalCodeLabel}
						</label>
						<input
							{...getInputProps(fields.code, { type: 'text' })}
							ref={codeRef}
							autoComplete="postal-code"
							autoCapitalize="characters"
							spellCheck={false}
							placeholder={
								terms.distanceUnit === 'mi' ? 'e.g. 94103' : 'e.g. K1A 0B1'
							}
							onFocus={() => setFrom('code')}
							className="border-input bg-background focus-visible:ring-ring aria-[invalid]:border-input-invalid h-12 w-full max-w-xs rounded-md border px-3 text-base focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-hidden"
						/>
						<div className="pt-1">
							<ErrorList id={fields.code.errorId} errors={fields.code.errors} />
						</div>
					</div>
				</div>
				<div role="alert" className="text-body-sm">
					{locationError ? (
						<p className="text-foreground-destructive">{locationError}</p>
					) : null}
				</div>
				<ErrorList id={fields.from.errorId} errors={fields.from.errors} />
			</fieldset>

			<fieldset
				aria-describedby={
					fields.radius.errors?.length ? fields.radius.errorId : undefined
				}
			>
				<legend className="text-h5 mb-4">How far?</legend>
				<div className="grid gap-3 sm:grid-cols-3">
					{RADIUS_OPTIONS[unit].map((radius) => (
						<RadioCard
							key={radius}
							name={fields.radius.name}
							value={String(radius)}
							checked={selectedRadius === radius}
							onChange={() => setSelectedRadius(radius)}
							className="items-center"
						>
							Within {formatRadius(radius, unit)}
						</RadioCard>
					))}
				</div>
				<ErrorList id={fields.radius.errorId} errors={fields.radius.errors} />
			</fieldset>

			<ErrorList id={form.errorId} errors={form.errors} />

			<StatusButton
				type="submit"
				size="lg"
				className="min-h-14 w-full text-lg sm:w-auto sm:self-start sm:px-16"
				status={locating || isSearching ? 'pending' : 'idle'}
				disabled={locating || isSearching}
			>
				{locating ? 'Getting your location…' : 'Find groups'}
			</StatusButton>
		</Form>
	)
}

function Results({ search }: { search: NonNullable<Search> }) {
	const { groups, near, radius, unit, widerRadius } = search
	const within = `within ${formatRadius(radius, unit)} of ${near}`
	const heading = groups.length
		? `${groups.length} ${groups.length === 1 ? 'group' : 'groups'} ${within}`
		: `No groups ${within}`

	return (
		<section aria-labelledby="results-heading" className="mt-16">
			<h2
				id="results-heading"
				// Focus the heading when results arrive, so screen readers announce
				// them and keyboard users start from here.
				ref={(element) => {
					if (!element) return
					element.focus({ preventScroll: true })
					element.scrollIntoView({ block: 'start' })
				}}
				tabIndex={-1}
				className="text-h4 scroll-mt-8 focus-visible:outline-hidden"
			>
				{heading}
			</h2>
			{groups.length ? (
				<ul className="mt-6 flex flex-col gap-4">
					{groups.map((group) => (
						<li key={group.id}>
							<GroupCard group={group} unit={unit} />
						</li>
					))}
				</ul>
			) : (
				<NoGroups search={search} widerRadius={widerRadius} />
			)}
		</section>
	)
}

function GroupCard({ group, unit }: { group: FoundGroup; unit: DistanceUnit }) {
	const user = useUser()
	const isMember = isGroupMember(user, group.id)
	const members = `${group.memberCount} ${group.memberCount === 1 ? 'member' : 'members'}`

	return (
		<article className="bg-muted flex flex-col gap-4 rounded-3xl p-5 sm:flex-row sm:items-center">
			<GroupImage group={group} className="size-24 shrink-0 rounded-2xl" />
			<div className="flex-1">
				<h3 className="text-h5 break-words">{group.name}</h3>
				<p className="text-body-sm text-muted-foreground mt-1">
					{formatDistance(group.distanceKm, unit)} away · {members}
				</p>
			</div>
			<Dialog
				title={group.name}
				trigger={(open) => (
					<Button
						type="button"
						size="lg"
						variant="outline"
						className="min-h-12"
						onClick={open}
					>
						See details
						<span className="sr-only"> about {group.name}</span>
					</Button>
				)}
			>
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
		navigation.formData?.get('groupId') === groupId
	return (
		<Form method="POST">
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
	group: FoundGroup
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

function NoGroups({
	search,
	widerRadius,
}: {
	search: NonNullable<Search>
	widerRadius: number | null
}) {
	const terms = useLocationTerms()
	return (
		<div className="bg-muted mt-6 flex flex-col gap-6 rounded-3xl p-6">
			<p className="text-body-md">
				Sorry, we didn't find any groups there yet.
			</p>
			{widerRadius ? (
				<Form method="POST">
					<input type="hidden" name="intent" value={searchIntent} />
					<input type="hidden" name="from" value={search.repeat.from} />
					<input type="hidden" name="code" value={search.repeat.code} />
					<input type="hidden" name="latitude" value={search.repeat.latitude} />
					<input
						type="hidden"
						name="longitude"
						value={search.repeat.longitude}
					/>
					<input type="hidden" name="radius" value={widerRadius} />
					<Button
						type="submit"
						size="lg"
						variant="outline"
						className="min-h-12"
					>
						Look within {formatRadius(widerRadius, search.unit)} instead
					</Button>
				</Form>
			) : null}
			<div>
				<p className="text-body-md font-semibold">
					Do you want to start a group?
				</p>
				<p className="text-body-sm text-muted-foreground mt-1">
					Other people near your {terms.postalCodeNoun} may be looking too.
				</p>
				<Button asChild size="lg" className="mt-4 min-h-12">
					<Link to="/groups/new">Start a group</Link>
				</Button>
			</div>
		</div>
	)
}

export function ErrorBoundary() {
	return <GeneralErrorBoundary />
}
