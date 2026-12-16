import { http, HttpResponse, passthrough, type HttpHandler } from 'msw'

/**
 * Mock of the Mapbox Geocoding API v6 forward and reverse endpoints (#34,
 * #33). It only answers
 * when the access token starts with "MOCK_"; a real token goes to Mapbox.
 *
 * A few real postal codes have their real coordinates, so distances between
 * them look right in dev. Any other well-formed code gets made-up coordinates
 * (always the same ones for the same code) inside its country, so you can try
 * any code. These codes are "unknown" and return no results:
 */
export const UNKNOWN_POSTAL_CODES = ['00000', 'X0X 0X0']

export const KNOWN_POSTAL_CODES: Record<
	string,
	{ latitude: number; longitude: number }
> = {
	// San Francisco Bay Area
	'US:94103': { latitude: 37.7726, longitude: -122.4099 },
	'US:94110': { latitude: 37.7485, longitude: -122.4184 },
	'US:94002': { latitude: 37.5161, longitude: -122.2916 },
	'US:95014': { latitude: 37.323, longitude: -122.0322 },
	// Elsewhere in the US
	'US:15203': { latitude: 40.4258, longitude: -79.9764 },
	// Pittsburgh's South Hills, for the seeded South Hills Walkers and Joe
	'US:15220': { latitude: 40.4181, longitude: -80.0526 },
	'US:15228': { latitude: 40.3696, longitude: -80.0439 },
	'US:60601': { latitude: 41.8858, longitude: -87.6181 },
	'US:10001': { latitude: 40.7506, longitude: -73.9972 },
	// Canada
	'CA:M5V 3L9': { latitude: 43.6426, longitude: -79.3871 },
	'CA:K1A 0B1': { latitude: 45.4236, longitude: -75.7009 },
	'CA:H2X 1Y4': { latitude: 45.5088, longitude: -73.5617 },
}

// Rough bounding boxes for made-up coordinates: [minLat, maxLat, minLon, maxLon]
const BOUNDS = {
	us: [30, 47, -122, -75],
	ca: [43, 53, -123, -64],
} as const

function hash(text: string) {
	let h = 2166136261
	for (const char of text) {
		h ^= char.charCodeAt(0)
		h = Math.imul(h, 16777619)
	}
	return (h >>> 0) / 2 ** 32
}

/** What the mock answers for a postal code; also handy for placing test data. */
export function lookup(postcode: string, country: string) {
	const code = postcode.toUpperCase().replace(/\s+/g, '')
	const display =
		country === 'ca' ? `${code.slice(0, 3)} ${code.slice(3)}` : code
	if (UNKNOWN_POSTAL_CODES.includes(display)) return null
	const known = KNOWN_POSTAL_CODES[`${country.toUpperCase()}:${display}`]
	if (known) return { name: display, ...known }
	const bounds = BOUNDS[country as keyof typeof BOUNDS]
	if (!bounds) return null
	const [minLat, maxLat, minLon, maxLon] = bounds
	return {
		name: display,
		latitude: minLat + hash(`lat:${display}`) * (maxLat - minLat),
		longitude: minLon + hash(`lon:${display}`) * (maxLon - minLon),
	}
}

/**
 * Reverse lookup: the nearest known postal code within about 10 km, or
 * nothing. Made-up codes can't be found this way.
 */
function reverseLookup(latitude: number, longitude: number) {
	let nearest: { key: string; degrees: number } | null = null
	for (const [key, point] of Object.entries(KNOWN_POSTAL_CODES)) {
		const degrees = Math.hypot(
			point.latitude - latitude,
			point.longitude - longitude,
		)
		if (!nearest || degrees < nearest.degrees) nearest = { key, degrees }
	}
	if (!nearest || nearest.degrees > 0.1) return null
	const [country, name] = nearest.key.split(':') as [string, string]
	return { country, name, ...KNOWN_POSTAL_CODES[nearest.key]! }
}

export const handlers: Array<HttpHandler> = [
	http.get(
		'https://api.mapbox.com/search/geocode/v6/reverse',
		({ request }) => {
			const url = new URL(request.url)
			if (!url.searchParams.get('access_token')?.startsWith('MOCK_')) {
				return passthrough()
			}
			const result = reverseLookup(
				Number(url.searchParams.get('latitude')),
				Number(url.searchParams.get('longitude')),
			)
			return HttpResponse.json({
				type: 'FeatureCollection',
				features: result
					? [
							{
								type: 'Feature',
								id: `mock.${result.country}.${result.name}`,
								geometry: {
									type: 'Point',
									coordinates: [result.longitude, result.latitude],
								},
								properties: {
									mapbox_id: `mock.${result.country}.${result.name}`,
									feature_type: 'postcode',
									name: result.name,
									coordinates: {
										latitude: result.latitude,
										longitude: result.longitude,
									},
									context: {
										country: {
											name:
												result.country === 'US' ? 'United States' : 'Canada',
											country_code: result.country,
										},
									},
								},
							},
						]
					: [],
				attribution: 'Mock Mapbox geocoding',
			})
		},
	),
	http.get(
		'https://api.mapbox.com/search/geocode/v6/forward',
		({ request }) => {
			const url = new URL(request.url)
			if (!url.searchParams.get('access_token')?.startsWith('MOCK_')) {
				return passthrough()
			}
			const postcode = url.searchParams.get('postcode') ?? ''
			const country = (url.searchParams.get('country') ?? '').toLowerCase()
			const result = postcode ? lookup(postcode, country) : null
			return HttpResponse.json({
				type: 'FeatureCollection',
				features: result
					? [
							{
								type: 'Feature',
								id: `mock.${country}.${result.name}`,
								geometry: {
									type: 'Point',
									coordinates: [result.longitude, result.latitude],
								},
								properties: {
									mapbox_id: `mock.${country}.${result.name}`,
									feature_type: 'postcode',
									name: result.name,
									coordinates: {
										latitude: result.latitude,
										longitude: result.longitude,
									},
								},
							},
						]
					: [],
				attribution: 'Mock Mapbox geocoding',
			})
		},
	),
]
