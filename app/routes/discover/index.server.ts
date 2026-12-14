import { parseWithZod } from '@conform-to/zod'
import { invariantResponse } from '@epic-web/invariant'
import { data } from 'react-router'
import { requireUserId } from '#app/utils/auth.server.ts'
import { prisma } from '#app/utils/db.server.ts'
import { geocodePostalCode } from '#app/utils/geocode.server.ts'
import { findGroupsNear, joinGroup } from '#app/utils/group-search.server.ts'
import {
	detectCountry,
	getLocationTerms,
	getPreferredLocale,
	normalizePostalCode,
	radiusToKm,
	RADIUS_OPTIONS,
	type Coordinates,
	type DistanceUnit,
} from '#app/utils/location.ts'
import { redirectWithToast } from '#app/utils/toast.server.ts'
import { MEMBERSHIP_STATUS } from '#app/utils/user.ts'
import { type Route } from './+types/index.ts'
import {
	createSearchSchema,
	joinIntent,
	searchIntent,
} from './search-schema.ts'

export async function loader({ request }: Route.LoaderArgs) {
	const userId = await requireUserId(request)
	const user = await prisma.user.findUniqueOrThrow({
		where: { id: userId },
		select: { postalCode: true, latitude: true, longitude: true },
	})
	// "My home location" needs saved coordinates, not just a postal code.
	const hasHome = user.latitude !== null && user.longitude !== null
	return { homePostalCode: hasHome ? user.postalCode : null }
}

export async function action({ request }: Route.ActionArgs) {
	const userId = await requireUserId(request)
	const formData = await request.formData()
	const intent = formData.get('intent')
	if (intent === joinIntent) return joinAction(userId, formData)
	if (intent === searchIntent) return searchAction(request, userId, formData)
	throw new Response(`Invalid intent "${intent}"`, { status: 400 })
}

async function searchAction(
	request: Request,
	userId: string,
	formData: FormData,
) {
	const { distanceUnit: unit } = getLocationTerms(
		getPreferredLocale(request.headers.get('accept-language')),
	)
	const submission = parseWithZod(formData, {
		schema: createSearchSchema(unit),
	})
	if (submission.status !== 'success') {
		return data(
			{ result: submission.reply(), search: null },
			{ status: submission.status === 'error' ? 400 : 200 },
		)
	}
	const query = submission.value

	const fail = (field: 'from' | 'code', message: string) =>
		data(
			{
				result: submission.reply({ fieldErrors: { [field]: [message] } }),
				search: null,
			},
			{ status: 400 },
		)

	let origin: Coordinates
	let near: string
	let code: string | undefined
	switch (query.from) {
		case 'home': {
			const user = await prisma.user.findUniqueOrThrow({
				where: { id: userId },
				select: { postalCode: true, latitude: true, longitude: true },
			})
			if (user.latitude === null || user.longitude === null) {
				return fail(
					'from',
					'Add your location in your profile first, or search another way.',
				)
			}
			origin = { latitude: user.latitude, longitude: user.longitude }
			near = 'your home'
			break
		}
		case 'current': {
			// Used for this search only: never stored, logged or put in a URL.
			origin = {
				latitude: query.latitude as number,
				longitude: query.longitude as number,
			}
			near = 'your current location'
			break
		}
		case 'code': {
			const country = detectCountry(query.code ?? '')
			const normalized = country
				? normalizePostalCode(query.code ?? '', country)
				: null
			invariantResponse(country && normalized, 'Invalid code', { status: 400 })
			// Temporary geocoding: free, and its results are never stored (#34).
			const result = await geocodePostalCode(
				{ postalCode: normalized, country },
				{ permanent: false },
			)
			if (result.status === 'not-found') {
				return fail('code', `We couldn't find ${normalized}. Check the code.`)
			}
			if (result.status === 'unavailable') {
				return fail(
					'code',
					"We can't look up codes right now. Please try again later, or use your home location.",
				)
			}
			origin = { latitude: result.latitude, longitude: result.longitude }
			near = normalized
			code = normalized
			break
		}
	}

	const groups = await findGroupsNear(origin, radiusToKm(query.radius, unit))
	const widerRadius = RADIUS_OPTIONS[unit].find((r) => r > query.radius) ?? null

	return {
		result: submission.reply(),
		search: {
			// A new id for each search, so the results get focus every time.
			id: crypto.randomUUID(),
			near,
			radius: query.radius,
			unit: unit satisfies DistanceUnit,
			widerRadius,
			// What to send again to search further out. For "current location"
			// these are the coordinates the browser just sent us.
			repeat: {
				from: query.from,
				code: code ?? '',
				latitude: query.from === 'current' ? String(origin.latitude) : '',
				longitude: query.from === 'current' ? String(origin.longitude) : '',
			},
			groups: groups.map(({ createdAt, ...group }) => ({
				...group,
				startedDisplay: createdAt.toLocaleDateString('en-US', {
					month: 'long',
					year: 'numeric',
				}),
			})),
		},
	}
}

async function joinAction(userId: string, formData: FormData) {
	const groupId = formData.get('groupId')
	invariantResponse(typeof groupId === 'string' && groupId, 'Missing group', {
		status: 400,
	})
	const joined = await joinGroup(userId, groupId)
	invariantResponse(joined, 'Group not found', { status: 404 })

	const { group, status } = joined
	if (status === MEMBERSHIP_STATUS.approved) {
		return redirectWithToast(`/groups/${group.id}`, {
			type: 'success',
			title: joined.joined
				? `Welcome to ${group.name}!`
				: `You're already a member of ${group.name}`,
			description: '',
		})
	}
	return redirectWithToast('/discover', {
		type: 'message',
		title:
			status === MEMBERSHIP_STATUS.pending
				? `Your request to join ${group.name} is waiting for approval`
				: `You can't join ${group.name}`,
		description: '',
	})
}
