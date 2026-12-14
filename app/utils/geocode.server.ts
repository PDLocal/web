/**
 * Turns a postal code and country into coordinates, using the Mapbox
 * Geocoding API v6 (#34). This is the only module that knows the provider.
 *
 * - Use `permanent: true` when the coordinates will be stored (saving a user's
 *   or a group's location). Mapbox only lets us store results from permanent
 *   geocoding, which is billed per request.
 * - Use `permanent: false` for one-off lookups that are never stored, such as
 *   a postal code typed into a search. Don't cache those results either:
 *   Mapbox counts caching as storing.
 *
 * In dev and tests, MAPBOX_ACCESS_TOKEN starts with "MOCK_" and MSW answers
 * instead of Mapbox (see tests/mocks/mapbox.ts).
 */
import { z } from 'zod'
import {
	normalizePostalCode,
	type Coordinates,
	type CountryCode,
} from './location.ts'

export const MAPBOX_FORWARD_URL =
	'https://api.mapbox.com/search/geocode/v6/forward'

export type GeocodeResult =
	| ({ status: 'found' } & Coordinates)
	/** Mapbox doesn't know this postal code. */
	| { status: 'not-found' }
	/** We couldn't ask: no token, a network error, or Mapbox returned an error. */
	| { status: 'unavailable' }

const MapboxResponseSchema = z.object({
	features: z.array(
		z.object({
			properties: z.object({
				feature_type: z.string(),
				name: z.string(),
				coordinates: z.object({
					latitude: z.number(),
					longitude: z.number(),
				}),
			}),
		}),
	),
})

export async function geocodePostalCode(
	{ postalCode, country }: { postalCode: string; country: CountryCode },
	{ permanent }: { permanent: boolean },
): Promise<GeocodeResult> {
	const normalized = normalizePostalCode(postalCode, country)
	if (!normalized) return { status: 'not-found' }

	const token = process.env.MAPBOX_ACCESS_TOKEN
	if (!token) {
		console.error('MAPBOX_ACCESS_TOKEN is not set, so geocoding is off')
		return { status: 'unavailable' }
	}

	const url = new URL(MAPBOX_FORWARD_URL)
	// Structured input: the postal code and country as separate fields. Mapbox
	// treats an ISO country code as a hard filter. Only the 5-digit part of a
	// ZIP+4 is a Mapbox postcode.
	url.searchParams.set(
		'postcode',
		country === 'US' ? normalized.slice(0, 5) : normalized,
	)
	url.searchParams.set('country', country.toLowerCase())
	url.searchParams.set('types', 'postcode')
	url.searchParams.set('autocomplete', 'false')
	url.searchParams.set('limit', '1')
	url.searchParams.set('permanent', String(permanent))
	url.searchParams.set('access_token', token)

	let json: unknown
	try {
		const response = await fetch(url, {
			signal: AbortSignal.timeout(5000),
		})
		if (!response.ok) {
			console.error(`Mapbox geocoding failed with status ${response.status}`)
			return { status: 'unavailable' }
		}
		json = await response.json()
	} catch (error) {
		console.error('Mapbox geocoding request failed', error)
		return { status: 'unavailable' }
	}

	const parsed = MapboxResponseSchema.safeParse(json)
	if (!parsed.success) {
		console.error('Unexpected Mapbox geocoding response', parsed.error)
		return { status: 'unavailable' }
	}

	// Only accept the postal code we asked for. Mapbox may return a nearby
	// one instead, which would put the user in the wrong place.
	const match = parsed.data.features.find(
		({ properties }) =>
			properties.feature_type === 'postcode' &&
			isSamePostalCode(properties.name, normalized, country),
	)
	if (!match) return { status: 'not-found' }

	const { latitude, longitude } = match.properties.coordinates
	return { status: 'found', latitude, longitude }
}

function isSamePostalCode(
	returned: string,
	requested: string,
	country: CountryCode,
) {
	const compact = (code: string) => code.toUpperCase().replace(/[\s-]/g, '')
	const got = compact(returned)
	const wanted = compact(requested)
	if (country === 'US') return got === wanted.slice(0, 5)
	// Canada: accept the full code, or its first three characters (the
	// "forward sortation area") if that's the level Mapbox has data for.
	return got === wanted || got === wanted.slice(0, 3)
}
