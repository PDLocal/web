import {
	getFormProps,
	getInputProps,
	useForm,
	type SubmissionResult,
} from '@conform-to/react'
import { getZodConstraint, parseWithZod } from '@conform-to/zod'
import {
	redirect,
	data,
	type Params,
	Form,
	useSearchParams,
	Link,
} from 'react-router'
import { safeRedirect } from 'remix-utils/safe-redirect'
import { z } from 'zod'
import { CheckboxField, ErrorList, Field } from '#app/components/forms.tsx'
import { LocationFields } from '#app/components/location-fields.tsx'
import { Spacer } from '#app/components/spacer.tsx'
import { StatusButton } from '#app/components/ui/status-button.tsx'
import {
	sessionKey,
	signupWithConnection,
	requireAnonymous,
} from '#app/utils/auth.server.ts'
import { ProviderNameSchema } from '#app/utils/connections.tsx'
import { prepareLocationForSave } from '#app/utils/location.server.ts'
import {
	getLocationTerms,
	getPreferredLocale,
	locationFormFields,
	refineLocation,
} from '#app/utils/location.ts'
import { useIsPending } from '#app/utils/misc.tsx'
import { authSessionStorage } from '#app/utils/session.server.ts'
import { redirectWithToast } from '#app/utils/toast.server.ts'
import { FirstNameSchema, LastNameSchema } from '#app/utils/user-validation.ts'
import { verifySessionStorage } from '#app/utils/verification.server.ts'
import { type Route } from './+types/$provider.ts'
import { onboardingEmailSessionKey } from './index.tsx'

export const providerIdKey = 'providerId'
export const prefilledProfileKey = 'prefilledProfile'

const SignupFormSchema = z
	.object({
		imageUrl: z.string().optional(),
		firstName: FirstNameSchema,
		lastName: LastNameSchema,
		agreeToTermsOfServiceAndPrivacyPolicy: z.boolean({
			required_error:
				'You must agree to the terms of service and privacy policy',
		}),
		remember: z.boolean().optional(),
		redirectTo: z.string().optional(),
		...locationFormFields,
	})
	.superRefine(refineLocation)

async function requireData({
	request,
	params,
}: {
	request: Request
	params: Params
}) {
	await requireAnonymous(request)
	const verifySession = await verifySessionStorage.getSession(
		request.headers.get('cookie'),
	)
	const email = verifySession.get(onboardingEmailSessionKey)
	const providerId = verifySession.get(providerIdKey)
	const result = z
		.object({
			email: z.string(),
			providerName: ProviderNameSchema,
			providerId: z.string().or(z.number()),
		})
		.safeParse({ email, providerName: params.provider, providerId })
	if (result.success) {
		return result.data
	} else {
		console.error(result.error)
		throw redirect('/signup')
	}
}

export async function loader({ request, params }: Route.LoaderArgs) {
	const { email } = await requireData({ request, params })

	const verifySession = await verifySessionStorage.getSession(
		request.headers.get('cookie'),
	)
	const prefilledProfile = verifySession.get(prefilledProfileKey)
	const { defaultCountry } = getLocationTerms(
		getPreferredLocale(request.headers.get('accept-language')),
	)

	return {
		email,
		status: 'idle',
		submission: {
			initialValue: { country: defaultCountry, ...prefilledProfile },
		} as SubmissionResult,
	}
}

export async function action({ request, params }: Route.ActionArgs) {
	const { email, providerId, providerName } = await requireData({
		request,
		params,
	})
	const formData = await request.formData()
	const verifySession = await verifySessionStorage.getSession(
		request.headers.get('cookie'),
	)

	const submission = await parseWithZod(formData, {
		schema: SignupFormSchema.transform(async (data, ctx) => {
			// Geocode before creating the user, so a bad postal code doesn't
			// leave a half-made account.
			const prepared = await prepareLocationForSave(data)
			if (!prepared.ok) {
				ctx.addIssue({
					path: ['postalCode'],
					code: 'custom',
					message: prepared.message,
				})
				return z.NEVER
			}
			const session = await signupWithConnection({
				...data,
				email,
				providerId: String(providerId),
				providerName,
				location: prepared.location,
			})
			return { ...data, session }
		}),
		async: true,
	})

	if (submission.status !== 'success') {
		return data(
			{ result: submission.reply() },
			{ status: submission.status === 'error' ? 400 : 200 },
		)
	}

	const { session, remember, redirectTo, firstName } = submission.value

	const authSession = await authSessionStorage.getSession(
		request.headers.get('cookie'),
	)
	authSession.set(sessionKey, session.id)
	const headers = new Headers()
	headers.append(
		'set-cookie',
		await authSessionStorage.commitSession(authSession, {
			expires: remember ? session.expirationDate : undefined,
		}),
	)
	headers.append(
		'set-cookie',
		await verifySessionStorage.destroySession(verifySession),
	)

	return redirectWithToast(
		safeRedirect(redirectTo),
		{ title: `Welcome, ${firstName}!`, description: 'Thanks for signing up!' },
		{ headers },
	)
}

export const meta: Route.MetaFunction = () => {
	return [{ title: 'Setup PD Local Account' }]
}

export default function OnboardingProviderRoute({
	loaderData,
	actionData,
}: Route.ComponentProps) {
	const isPending = useIsPending()
	const [searchParams] = useSearchParams()
	const redirectTo = searchParams.get('redirectTo')

	const [form, fields] = useForm({
		id: 'onboarding-provider-form',
		constraint: getZodConstraint(SignupFormSchema),
		lastResult: actionData?.result ?? loaderData.submission,
		onValidate({ formData }) {
			return parseWithZod(formData, { schema: SignupFormSchema })
		},
		shouldRevalidate: 'onBlur',
	})

	return (
		<div className="container flex min-h-full flex-col justify-center pt-20 pb-32">
			<div className="mx-auto w-full max-w-lg">
				<div className="flex flex-col gap-3 text-center">
					<h1 className="text-h1">Welcome aboard!</h1>
					{/* The email is one long "word", so it can't share the headline's
					    line or size without overflowing the column; [overflow-wrap:anywhere]
					    wraps a very long address instead of overflowing. */}
					<p className="text-body-lg [overflow-wrap:anywhere]">
						Your email: <strong>{loaderData.email}</strong>
					</p>
					<p className="text-body-md text-muted-foreground">
						Please enter your details.
					</p>
				</div>
				<Spacer size="xs" />
				<Form
					method="POST"
					className="mx-auto max-w-sm min-w-full sm:min-w-[368px]"
					{...getFormProps(form)}
				>
					{fields.imageUrl.initialValue ? (
						<div className="mb-4 flex flex-col items-center justify-center gap-4">
							<img
								src={fields.imageUrl.initialValue}
								alt="Your profile photo"
								className="size-24 rounded-full"
							/>
							<p className="text-body-sm text-muted-foreground">
								You can change your photo later
							</p>
							<input {...getInputProps(fields.imageUrl, { type: 'hidden' })} />
						</div>
					) : null}
					<Field
						labelProps={{
							htmlFor: fields.firstName.id,
							children: 'First name',
						}}
						inputProps={{
							...getInputProps(fields.firstName, { type: 'text' }),
							autoComplete: 'given-name',
						}}
						errors={fields.firstName.errors}
					/>
					<Field
						labelProps={{ htmlFor: fields.lastName.id, children: 'Last name' }}
						inputProps={{
							...getInputProps(fields.lastName, { type: 'text' }),
							autoComplete: 'family-name',
						}}
						errors={fields.lastName.errors}
					/>

					<LocationFields
						country={fields.country}
						postalCode={fields.postalCode}
					/>

					<CheckboxField
						labelProps={{
							htmlFor: fields.agreeToTermsOfServiceAndPrivacyPolicy.id,
							// New tab, so following a link doesn't lose what's typed here.
							children: (
								<>
									Do you agree to our{' '}
									<Link
										to="/tos"
										target="_blank"
										rel="noopener"
										className="underline"
									>
										Terms of Service
									</Link>{' '}
									and{' '}
									<Link
										to="/privacy"
										target="_blank"
										rel="noopener"
										className="underline"
									>
										Privacy Policy
									</Link>
									?
								</>
							),
						}}
						buttonProps={getInputProps(
							fields.agreeToTermsOfServiceAndPrivacyPolicy,
							{ type: 'checkbox' },
						)}
						errors={fields.agreeToTermsOfServiceAndPrivacyPolicy.errors}
					/>
					<CheckboxField
						labelProps={{
							htmlFor: fields.remember.id,
							children: 'Remember me',
						}}
						buttonProps={getInputProps(fields.remember, { type: 'checkbox' })}
						errors={fields.remember.errors}
					/>

					{redirectTo ? (
						<input type="hidden" name="redirectTo" value={redirectTo} />
					) : null}

					<ErrorList errors={form.errors} id={form.errorId} />

					<div className="flex items-center justify-between gap-6">
						<StatusButton
							className="w-full"
							status={isPending ? 'pending' : (form.status ?? 'idle')}
							type="submit"
							disabled={isPending}
						>
							Create an account
						</StatusButton>
					</div>
				</Form>
			</div>
		</div>
	)
}
