import { getFormProps, getInputProps, useForm } from '@conform-to/react'
import { getZodConstraint, parseWithZod } from '@conform-to/zod'
import { invariantResponse } from '@epic-web/invariant'
import { type SEOHandle } from '@nasa-gcn/remix-seo'
import { Img } from 'openimg/react'
import { data, Link, useFetcher } from 'react-router'
import { z } from 'zod'
import { ErrorList, Field } from '#app/components/forms.tsx'
import { LocationFields } from '#app/components/location-fields.tsx'
import { Button } from '#app/components/ui/button.tsx'
import { Icon } from '#app/components/ui/icon.tsx'
import { StatusButton } from '#app/components/ui/status-button.tsx'
import { requireUserId, sessionKey } from '#app/utils/auth.server.ts'
import { prisma } from '#app/utils/db.server.ts'
import { prepareLocationForSave } from '#app/utils/location.server.ts'
import { locationFormFields, refineLocation } from '#app/utils/location.ts'
import { getUserImgSrc, useDoubleCheck } from '#app/utils/misc.tsx'
import { useLocationTerms } from '#app/utils/request-info.ts'
import { authSessionStorage } from '#app/utils/session.server.ts'
import { redirectWithToast } from '#app/utils/toast.server.ts'
import { FirstNameSchema, LastNameSchema } from '#app/utils/user-validation.ts'
import { getUserFullName } from '#app/utils/user.ts'
import { type Route } from './+types/index.ts'
import { twoFAVerificationType } from './two-factor/_layout.tsx'

export const handle: SEOHandle = {
	getSitemapEntries: () => null,
}

const ProfileFormSchema = z.object({
	firstName: FirstNameSchema,
	lastName: LastNameSchema,
})

const LocationFormSchema = z
	.object(locationFormFields)
	.superRefine(refineLocation)

export async function loader({ request }: Route.LoaderArgs) {
	const userId = await requireUserId(request)
	const user = await prisma.user.findUniqueOrThrow({
		where: { id: userId },
		select: {
			id: true,
			firstName: true,
			lastName: true,
			email: true,
			postalCode: true,
			country: true,
			image: {
				select: { objectKey: true },
			},
			_count: {
				select: {
					sessions: {
						where: {
							expirationDate: { gt: new Date() },
						},
					},
				},
			},
		},
	})

	const twoFactorVerification = await prisma.verification.findUnique({
		select: { id: true },
		where: { target_type: { type: twoFAVerificationType, target: userId } },
	})

	const password = await prisma.password.findUnique({
		select: { userId: true },
		where: { userId },
	})

	return {
		user,
		hasPassword: Boolean(password),
		isTwoFactorEnabled: Boolean(twoFactorVerification),
	}
}

type ProfileActionArgs = {
	request: Request
	userId: string
	formData: FormData
}
const profileUpdateActionIntent = 'update-profile'
const locationUpdateActionIntent = 'update-location'
const signOutOfSessionsActionIntent = 'sign-out-of-sessions'
const deleteDataActionIntent = 'delete-data'

export async function action({ request }: Route.ActionArgs) {
	const userId = await requireUserId(request)
	const formData = await request.formData()
	const intent = formData.get('intent')
	switch (intent) {
		case profileUpdateActionIntent: {
			return profileUpdateAction({ request, userId, formData })
		}
		case locationUpdateActionIntent: {
			return locationUpdateAction({ request, userId, formData })
		}
		case signOutOfSessionsActionIntent: {
			return signOutOfSessionsAction({ request, userId, formData })
		}
		case deleteDataActionIntent: {
			return deleteDataAction({ request, userId, formData })
		}
		default: {
			throw new Response(`Invalid intent "${intent}"`, { status: 400 })
		}
	}
}

export default function EditUserProfile({ loaderData }: Route.ComponentProps) {
	return (
		<div className="flex flex-col gap-12">
			<div className="flex justify-center">
				<div className="relative size-52">
					<Img
						src={getUserImgSrc(loaderData.user.image?.objectKey)}
						alt={getUserFullName(loaderData.user)}
						className="h-full w-full rounded-full object-cover"
						width={832}
						height={832}
						isAboveFold
					/>
					<Button
						asChild
						variant="outline"
						className="absolute top-3 -right-3 flex size-10 items-center justify-center rounded-full p-0"
					>
						<Link
							preventScrollReset
							to="photo"
							title="Change profile photo"
							aria-label="Change profile photo"
						>
							<Icon name="camera" className="size-4" />
						</Link>
					</Button>
				</div>
			</div>
			<UpdateProfile loaderData={loaderData} />
			<UpdateLocation loaderData={loaderData} />

			<div className="border-foreground col-span-6 my-6 h-1 border-b-[1.5px]" />
			<div className="col-span-full flex flex-col gap-6">
				<div>
					<Link className="link" to="change-email">
						<Icon name="envelope-closed">
							Change email from {loaderData.user.email}
						</Icon>
					</Link>
				</div>
				<div>
					<Link className="link" to="two-factor">
						{loaderData.isTwoFactorEnabled ? (
							<Icon name="lock-closed">2FA is enabled</Icon>
						) : (
							<Icon name="lock-open-1">Enable 2FA</Icon>
						)}
					</Link>
				</div>
				<div>
					<Link
						className="link"
						to={loaderData.hasPassword ? 'password' : 'password/create'}
					>
						<Icon name="dots-horizontal">
							{loaderData.hasPassword ? 'Change Password' : 'Create a Password'}
						</Icon>
					</Link>
				</div>
				<div>
					<Link className="link" to="connections">
						<Icon name="link-2">Manage connections</Icon>
					</Link>
				</div>
				<div>
					<Link className="link" to="passkeys">
						<Icon name="passkey">Manage passkeys</Icon>
					</Link>
				</div>
				<div>
					<Link
						className="link"
						reloadDocument
						download="my-pd-local-data.json"
						to="/resources/download-user-data"
					>
						<Icon name="download">Download your data</Icon>
					</Link>
				</div>
				<SignOutOfSessions loaderData={loaderData} />
				<DeleteData />
			</div>
		</div>
	)
}

async function profileUpdateAction({ userId, formData }: ProfileActionArgs) {
	const submission = parseWithZod(formData, { schema: ProfileFormSchema })
	if (submission.status !== 'success') {
		return data(
			{ result: submission.reply() },
			{ status: submission.status === 'error' ? 400 : 200 },
		)
	}

	const { firstName, lastName } = submission.value

	await prisma.user.update({
		select: { id: true },
		where: { id: userId },
		data: { firstName, lastName },
	})

	return {
		result: submission.reply(),
	}
}

function UpdateProfile({
	loaderData,
}: {
	loaderData: Route.ComponentProps['loaderData']
}) {
	const fetcher = useFetcher<typeof profileUpdateAction>()

	const [form, fields] = useForm({
		id: 'edit-profile',
		constraint: getZodConstraint(ProfileFormSchema),
		lastResult: fetcher.data?.result,
		onValidate({ formData }) {
			return parseWithZod(formData, { schema: ProfileFormSchema })
		},
		defaultValue: {
			firstName: loaderData.user.firstName,
			lastName: loaderData.user.lastName,
		},
	})

	return (
		<fetcher.Form method="POST" {...getFormProps(form)}>
			<div className="grid grid-cols-6 gap-x-10">
				<Field
					className="col-span-3"
					labelProps={{ htmlFor: fields.firstName.id, children: 'First name' }}
					inputProps={{
						...getInputProps(fields.firstName, { type: 'text' }),
						autoComplete: 'given-name',
					}}
					errors={fields.firstName.errors}
				/>
				<Field
					className="col-span-3"
					labelProps={{ htmlFor: fields.lastName.id, children: 'Last name' }}
					inputProps={{
						...getInputProps(fields.lastName, { type: 'text' }),
						autoComplete: 'family-name',
					}}
					errors={fields.lastName.errors}
				/>
			</div>

			<ErrorList errors={form.errors} id={form.errorId} />

			<div className="mt-8 flex justify-center">
				<StatusButton
					type="submit"
					size="wide"
					name="intent"
					value={profileUpdateActionIntent}
					status={
						fetcher.state !== 'idle' ? 'pending' : (form.status ?? 'idle')
					}
				>
					Save changes
				</StatusButton>
			</div>
		</fetcher.Form>
	)
}

async function locationUpdateAction({ userId, formData }: ProfileActionArgs) {
	const submission = parseWithZod(formData, { schema: LocationFormSchema })
	if (submission.status !== 'success') {
		return data(
			{ result: submission.reply() },
			{ status: submission.status === 'error' ? 400 : 200 },
		)
	}

	const prepared = await prepareLocationForSave(submission.value)
	if (!prepared.ok) {
		return data(
			{
				result: submission.reply({
					fieldErrors: { postalCode: [prepared.message] },
				}),
			},
			{ status: 400 },
		)
	}

	await prisma.user.update({
		select: { id: true },
		where: { id: userId },
		data: prepared.location,
	})

	return { result: submission.reply() }
}

function UpdateLocation({
	loaderData,
}: {
	loaderData: Route.ComponentProps['loaderData']
}) {
	const fetcher = useFetcher<typeof locationUpdateAction>()
	const terms = useLocationTerms()

	const [form, fields] = useForm({
		id: 'edit-location',
		constraint: getZodConstraint(LocationFormSchema),
		lastResult: fetcher.data?.result,
		onValidate({ formData }) {
			return parseWithZod(formData, { schema: LocationFormSchema })
		},
		shouldRevalidate: 'onBlur',
		defaultValue: {
			country: loaderData.user.country ?? terms.defaultCountry,
			postalCode: loaderData.user.postalCode ?? '',
		},
	})

	const saved =
		fetcher.state === 'idle' && fetcher.data?.result.status === 'success'

	return (
		<fetcher.Form method="POST" {...getFormProps(form)}>
			<LocationFields
				country={fields.country}
				postalCode={fields.postalCode}
				legend="Your location"
			/>
			<p className="text-body-xs text-muted-foreground -mt-2 mb-4">
				To remove your location, clear the {terms.postalCodeNoun} and save.
			</p>
			<ErrorList errors={form.errors} id={form.errorId} />
			<div className="flex flex-col items-center gap-3">
				<StatusButton
					type="submit"
					size="wide"
					name="intent"
					value={locationUpdateActionIntent}
					status={
						fetcher.state !== 'idle' ? 'pending' : (form.status ?? 'idle')
					}
				>
					Save location
				</StatusButton>
				<p role="status" className="text-body-sm min-h-6">
					{saved ? 'Your location is saved.' : ''}
				</p>
			</div>
		</fetcher.Form>
	)
}

async function signOutOfSessionsAction({ request, userId }: ProfileActionArgs) {
	const authSession = await authSessionStorage.getSession(
		request.headers.get('cookie'),
	)
	const sessionId = authSession.get(sessionKey)
	invariantResponse(
		sessionId,
		'You must be authenticated to sign out of other sessions',
	)
	await prisma.session.deleteMany({
		where: {
			userId,
			id: { not: sessionId },
		},
	})
	return { status: 'success' } as const
}

function SignOutOfSessions({
	loaderData,
}: {
	loaderData: Route.ComponentProps['loaderData']
}) {
	const dc = useDoubleCheck()

	const fetcher = useFetcher<typeof signOutOfSessionsAction>()
	const otherSessionsCount = loaderData.user._count.sessions - 1
	return (
		<div>
			{otherSessionsCount ? (
				<fetcher.Form method="POST">
					<StatusButton
						{...dc.getButtonProps({
							type: 'submit',
							name: 'intent',
							value: signOutOfSessionsActionIntent,
						})}
						variant={dc.doubleCheck ? 'destructive' : 'default'}
						status={
							fetcher.state !== 'idle'
								? 'pending'
								: (fetcher.data?.status ?? 'idle')
						}
					>
						<Icon name="avatar">
							{dc.doubleCheck
								? `Are you sure?`
								: `Sign out of ${otherSessionsCount} other sessions`}
						</Icon>
					</StatusButton>
				</fetcher.Form>
			) : (
				<Icon name="avatar">This is your only session</Icon>
			)}
		</div>
	)
}

async function deleteDataAction({ userId }: ProfileActionArgs) {
	await prisma.user.delete({ where: { id: userId } })
	return redirectWithToast('/', {
		type: 'success',
		title: 'Data Deleted',
		description: 'All of your data has been deleted',
	})
}

function DeleteData() {
	const dc = useDoubleCheck()

	const fetcher = useFetcher<typeof deleteDataAction>()
	return (
		<div>
			<fetcher.Form method="POST">
				<StatusButton
					{...dc.getButtonProps({
						type: 'submit',
						name: 'intent',
						value: deleteDataActionIntent,
					})}
					variant={dc.doubleCheck ? 'destructive' : 'default'}
					status={fetcher.state !== 'idle' ? 'pending' : 'idle'}
				>
					<Icon name="trash">
						{dc.doubleCheck ? `Are you sure?` : `Delete all your data`}
					</Icon>
				</StatusButton>
			</fetcher.Form>
		</div>
	)
}
