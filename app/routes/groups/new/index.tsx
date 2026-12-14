import {
	getFormProps,
	getInputProps,
	getTextareaProps,
	useForm,
} from '@conform-to/react'
import { getZodConstraint, parseWithZod } from '@conform-to/zod'
import { type SEOHandle } from '@nasa-gcn/remix-seo'
import { Form, Link, useNavigation } from 'react-router'
import { GeneralErrorBoundary } from '#app/components/error-boundary.tsx'
import { ErrorList, Field, TextareaField } from '#app/components/forms.tsx'
import { GroupCard } from '#app/components/group-card.tsx'
import { LocationFields } from '#app/components/location-fields.tsx'
import { Button } from '#app/components/ui/button.tsx'
import { StatusButton } from '#app/components/ui/status-button.tsx'
import { useLocationTerms } from '#app/utils/request-info.ts'
import { type Route } from './+types/index.ts'
import {
	createIntent,
	CreateGroupSchema,
	GROUP_DESCRIPTION_MAX,
	GROUP_NAME_MAX,
	showFormIntent,
} from './new-group-schema.ts'

export { action, loader } from './index.server.ts'

export const handle: SEOHandle = {
	getSitemapEntries: () => null,
}

export const meta: Route.MetaFunction = () => [
	{ title: 'Start a group | PD Local' },
]

// Each step comes from a form post. Reloading the loader's data afterwards
// would only send the user back to /discover.
export function shouldRevalidate() {
	return false
}

type Step = NonNullable<Route.ComponentProps['actionData']>
type NearbyStep = Extract<Step, { step: 'nearby' }>
type FormStep = Extract<Step, { step: 'form' }>

/** Moves focus to a step's heading, so screen readers announce the step. */
function focusHeading(element: HTMLHeadingElement | null) {
	element?.focus({ preventScroll: true })
	element?.scrollIntoView({ block: 'start' })
}

function Heading({ children }: { children: React.ReactNode }) {
	return (
		<h1
			ref={focusHeading}
			tabIndex={-1}
			className="text-h2 scroll-mt-8 focus-visible:outline-hidden"
		>
			{children}
		</h1>
	)
}

export default function NewGroupRoute({ actionData }: Route.ComponentProps) {
	return (
		<main className="container max-w-3xl py-12">
			{!actionData ? (
				<StartOnDiscover />
			) : actionData.step === 'limit' ? (
				<LimitReached key="limit" max={actionData.max} />
			) : actionData.step === 'nearby' ? (
				<NearbyGroups key="nearby" step={actionData} />
			) : (
				<NewGroupForm key="form" step={actionData} />
			)}
		</main>
	)
}

/** Only seen if a browser didn't say it was a plain visit (see the loader). */
function StartOnDiscover() {
	return (
		<>
			<Heading>Start a group</Heading>
			<p className="text-body-md mt-6">
				First, let's see if there's already a group near you.
			</p>
			<Button asChild size="lg" className="mt-8 min-h-12">
				<Link to="/discover">Find groups near you</Link>
			</Button>
		</>
	)
}

function LimitReached({ max }: { max: number }) {
	return (
		<>
			<Heading>You already organize {max} groups</Heading>
			<p className="text-body-md mt-6">
				That's the most one person can start for now. If you'd like to start
				another, please email us at{' '}
				<a href="mailto:hello@pdlocal.org" className="text-primary underline">
					hello@pdlocal.org
				</a>{' '}
				and we'll help.
			</p>
			<Button asChild size="lg" variant="outline" className="mt-8 min-h-12">
				<Link to="/discover">Back to finding a group</Link>
			</Button>
		</>
	)
}

function NearbyGroups({ step }: { step: NearbyStep }) {
	const { groups, place, unit, within } = step
	const navigation = useNavigation()
	const isContinuing =
		navigation.state !== 'idle' &&
		navigation.formData?.get('intent') === showFormIntent
	const count =
		groups.length === 1
			? 'There is already a group'
			: `There are already ${groups.length} groups`

	return (
		<>
			<Heading>
				{count} within {within}
			</Heading>
			<p className="text-body-md mt-4">
				Joining one may be easier than starting your own, and you'd meet more
				people.
			</p>
			<ul className="mt-8 flex flex-col gap-4">
				{groups.map((group) => (
					<li key={group.id}>
						<GroupCard group={group} unit={unit} />
					</li>
				))}
			</ul>
			<Form
				method="POST"
				className="border-border mt-10 rounded-3xl border p-6"
			>
				<h2 className="text-h5">Still want your own group?</h2>
				<p className="text-body-sm text-muted-foreground mt-1">
					There are good reasons for a second group nearby, such as one for
					caregivers, for people with young-onset Parkinson’s, or in another
					language.
				</p>
				<input type="hidden" name="intent" value={showFormIntent} />
				<input
					type="hidden"
					name="postalCode"
					value={place?.postalCode ?? ''}
				/>
				<input type="hidden" name="country" value={place?.country ?? ''} />
				<StatusButton
					type="submit"
					size="lg"
					variant="outline"
					className="mt-4 min-h-12"
					status={isContinuing ? 'pending' : 'idle'}
					disabled={isContinuing}
				>
					Start a new group anyway
				</StatusButton>
			</Form>
		</>
	)
}

function NewGroupForm({ step }: { step: FormStep }) {
	const terms = useLocationTerms()
	const navigation = useNavigation()
	const isCreating =
		navigation.state !== 'idle' &&
		navigation.formData?.get('intent') === createIntent

	const [form, fields] = useForm({
		id: 'new-group',
		constraint: getZodConstraint(CreateGroupSchema),
		lastResult: step.result,
		defaultValue: {
			country: step.place?.country ?? terms.defaultCountry,
			postalCode: step.place?.postalCode ?? '',
		},
		onValidate({ formData }) {
			return parseWithZod(formData, { schema: CreateGroupSchema })
		},
		shouldRevalidate: 'onBlur',
	})

	return (
		<>
			<Heading>Start a group</Heading>
			<p className="text-body-md mt-4">
				You'll be the group's organizer. You can change all of this later.
			</p>
			{step.notice ? (
				<p role="status" className="text-body-md bg-muted mt-6 rounded-2xl p-4">
					{step.notice}
				</p>
			) : null}
			<Form method="POST" className="mt-8" {...getFormProps(form)}>
				<input type="hidden" name="intent" value={createIntent} />
				<Field
					labelProps={{ htmlFor: fields.name.id, children: 'Group name' }}
					inputProps={{
						...getInputProps(fields.name, { type: 'text' }),
						maxLength: GROUP_NAME_MAX,
						autoComplete: 'off',
						className: 'h-12 mt-2',
					}}
					errors={fields.name.errors}
				/>
				<TextareaField
					labelProps={{
						htmlFor: fields.description.id,
						children: 'Description (optional)',
					}}
					textareaProps={{
						...getTextareaProps(fields.description),
						maxLength: GROUP_DESCRIPTION_MAX,
						rows: 5,
						placeholder: 'Who is the group for, and when does it meet?',
						className: 'mt-2',
					}}
					errors={fields.description.errors}
				/>
				<LocationFields
					country={fields.country}
					postalCode={fields.postalCode}
					legend="Where does the group meet?"
					help={`People near this ${terms.postalCodeNoun} will be able to find the group.`}
				/>
				<ErrorList errors={form.errors} id={form.errorId} />
				<StatusButton
					type="submit"
					size="lg"
					className="mt-6 min-h-14 w-full text-lg"
					status={isCreating ? 'pending' : (form.status ?? 'idle')}
					disabled={isCreating}
				>
					Start the group
				</StatusButton>
			</Form>
		</>
	)
}

export function ErrorBoundary() {
	return <GeneralErrorBoundary />
}
