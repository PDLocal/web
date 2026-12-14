import { parseWithZod } from '@conform-to/zod'
import { data, redirect } from 'react-router'
import { prisma } from '#app/utils/db.server.ts'
import {
	geocodePostalCode,
	reverseGeocodePostalCode,
} from '#app/utils/geocode.server.ts'
import {
	createGroup,
	findNameClash,
	hasReachedGroupLimit,
	MAX_ORGANIZED_GROUPS,
	notifyGroupCreated,
} from '#app/utils/group-create.server.ts'
import { findGroupsNear, toGroupCard } from '#app/utils/group-search.server.ts'
import { prepareLocationForSave } from '#app/utils/location.server.ts'
import {
	detectCountry,
	formatRadius,
	getLocationTerms,
	getPreferredLocale,
	NEARBY_RADIUS,
	normalizePostalCode,
	radiusToKm,
	type Coordinates,
	type CountryCode,
	type DistanceUnit,
} from '#app/utils/location.ts'
import { requireUserWithPermission } from '#app/utils/permissions.server.ts'
import { redirectWithToast } from '#app/utils/toast.server.ts'
import { type Route } from './+types/index.ts'
import {
	createIntent,
	CreateGroupSchema,
	showFormIntent,
	ShowFormSchema,
	startIntent,
	StartSchema,
} from './new-group-schema.ts'

type Place = { postalCode: string; country: CountryCode }

/**
 * Starting a group begins on /discover (#33), so that people see the groups
 * near them first. Every step here is a POST from the step before.
 *
 * Someone who just visits /groups/new is sent to /discover. Two kinds of
 * request must not be: React Router reloading this page's data after one of
 * its own form posts (a fetch, not a browser navigation), and a form post
 * without JavaScript, whose loader request keeps the form's content type.
 */
export async function loader({ request }: Route.LoaderArgs) {
	await requireUserWithPermission(request, 'create:group:any')
	const isBrowserVisit = request.headers.get('sec-fetch-mode') === 'navigate'
	const isFormPost = /form/i.test(request.headers.get('content-type') ?? '')
	if (isBrowserVisit && !isFormPost) throw redirect('/discover')
	return null
}

export async function action({ request }: Route.ActionArgs) {
	const userId = await requireUserWithPermission(request, 'create:group:any')
	const { distanceUnit: unit } = getLocationTerms(
		getPreferredLocale(request.headers.get('accept-language')),
	)
	// Checked at every step, so the limit holds even for a hand-made POST.
	if (await hasReachedGroupLimit(userId)) {
		return { step: 'limit' as const, max: MAX_ORGANIZED_GROUPS }
	}

	const formData = await request.formData()
	const intent = formData.get('intent')
	switch (intent) {
		case startIntent:
			return startAction(userId, formData, unit)
		case showFormIntent:
			return showFormAction(formData)
		case createIntent:
			return createAction(userId, formData, unit)
		default:
			throw new Response(`Invalid intent "${intent}"`, { status: 400 })
	}
}

function showForm(place: Place | null, notice?: string) {
	return { step: 'form' as const, place, notice, result: undefined }
}

/** From /discover: work out where the search was, then look for groups. */
async function startAction(
	userId: string,
	formData: FormData,
	unit: DistanceUnit,
) {
	const submission = StartSchema.safeParse(Object.fromEntries(formData))
	if (!submission.success) return showForm(null)
	const start = submission.data

	let place: Place | null = null
	let origin: Coordinates | null = null
	switch (start.from) {
		case 'home': {
			const user = await prisma.user.findUniqueOrThrow({
				where: { id: userId },
				select: {
					postalCode: true,
					country: true,
					latitude: true,
					longitude: true,
				},
			})
			const country = user.country as CountryCode | null
			if (user.postalCode && country) {
				place = { postalCode: user.postalCode, country }
			}
			if (user.latitude !== null && user.longitude !== null) {
				origin = { latitude: user.latitude, longitude: user.longitude }
			}
			break
		}
		case 'code': {
			const country = detectCountry(start.code ?? '')
			const postalCode = country
				? normalizePostalCode(start.code ?? '', country)
				: null
			if (!country || !postalCode) break
			place = { postalCode, country }
			// Temporary geocoding: only to look for groups, never stored.
			const found = await geocodePostalCode(place, { permanent: false })
			if (found.status === 'found') origin = found
			break
		}
		case 'current': {
			if (start.latitude === undefined || start.longitude === undefined) break
			origin = { latitude: start.latitude, longitude: start.longitude }
			// Permanent: the postal code goes into the form, to be saved.
			const found = await reverseGeocodePostalCode(origin, { permanent: true })
			if (found.status === 'found') {
				place = { postalCode: found.postalCode, country: found.country }
			}
			break
		}
	}

	if (!origin) return showForm(place)

	const groups = await findGroupsNear(
		origin,
		radiusToKm(NEARBY_RADIUS[unit], unit),
	)
	if (!groups.length) {
		return showForm(
			place,
			place
				? undefined
				: "We couldn't find a code for your location. Please enter it below.",
		)
	}
	return {
		step: 'nearby' as const,
		place,
		unit,
		within: formatRadius(NEARBY_RADIUS[unit], unit),
		groups: groups.map(toGroupCard),
	}
}

/** "Start a new group anyway". */
function showFormAction(formData: FormData) {
	const submission = ShowFormSchema.safeParse(Object.fromEntries(formData))
	const place =
		submission.success && submission.data.postalCode
			? normalizePostalCode(submission.data.postalCode, submission.data.country)
			: null
	return showForm(
		place && submission.success
			? { postalCode: place, country: submission.data.country }
			: null,
	)
}

async function createAction(
	userId: string,
	formData: FormData,
	unit: DistanceUnit,
) {
	const submission = parseWithZod(formData, { schema: CreateGroupSchema })
	const fail = (fieldErrors?: Record<string, Array<string>>) =>
		data(
			{
				step: 'form' as const,
				place: null,
				notice: undefined,
				result: submission.reply({ fieldErrors }),
			},
			{ status: 400 },
		)
	if (submission.status !== 'success') return fail()
	const { name, description, postalCode, country } = submission.value

	// Permanent geocoding: the group keeps these coordinates.
	const prepared = await prepareLocationForSave({ postalCode, country })
	if (!prepared.ok) return fail({ postalCode: [prepared.message] })
	const { location } = prepared
	if (
		location.postalCode === null ||
		location.country === null ||
		location.latitude === null ||
		location.longitude === null
	) {
		return fail({ postalCode: ['Enter where the group meets'] })
	}
	const origin = { latitude: location.latitude, longitude: location.longitude }

	const nearbyKm = radiusToKm(NEARBY_RADIUS[unit], unit)
	const clash = await findNameClash(name, origin, nearbyKm)
	if (clash) {
		return fail({
			name: [
				`There's already a group called “${clash.name}” within ${formatRadius(NEARBY_RADIUS[unit], unit)}. Choose another name, for example one that says who the group is for.`,
			],
		})
	}

	const group = await createGroup({
		userId,
		name,
		description,
		postalCode: location.postalCode,
		country: location.country,
		...origin,
	})
	const creator = await prisma.user.findUniqueOrThrow({
		where: { id: userId },
		select: { firstName: true, lastName: true, email: true },
	})
	await notifyGroupCreated({ group, creator })

	return redirectWithToast(`/groups/${group.id}`, {
		type: 'success',
		title: `${group.name} is ready`,
		description: "You're its organizer.",
	})
}
