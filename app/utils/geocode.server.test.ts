import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, test } from 'vitest'
import { server } from '#tests/mocks/index.ts'
import { KNOWN_POSTAL_CODES } from '#tests/mocks/mapbox.ts'
import { consoleError } from '#tests/setup/setup-test-env.ts'
import {
	geocodePostalCode,
	MAPBOX_FORWARD_URL,
	MAPBOX_REVERSE_URL,
	reverseGeocodePostalCode,
} from './geocode.server.ts'
import { prepareLocationForSave } from './location.server.ts'

const originalToken = process.env.MAPBOX_ACCESS_TOKEN
afterEach(() => {
	process.env.MAPBOX_ACCESS_TOKEN = originalToken
})

/** Records the URL of each request to Mapbox, while the mock still answers. */
function recordRequests() {
	const urls: Array<URL> = []
	server.events.on('request:start', ({ request }) => {
		if (request.url.startsWith(MAPBOX_FORWARD_URL))
			urls.push(new URL(request.url))
	})
	return urls
}
afterEach(() => server.events.removeAllListeners())

describe('geocodePostalCode', () => {
	test('returns coordinates for a known US zip code', async () => {
		const result = await geocodePostalCode(
			{ postalCode: '94103', country: 'US' },
			{ permanent: true },
		)
		expect(result).toEqual({
			status: 'found',
			...KNOWN_POSTAL_CODES['US:94103'],
		})
	})

	test('returns coordinates for a Canadian postal code typed any way', async () => {
		const result = await geocodePostalCode(
			{ postalCode: 'k1a0b1', country: 'CA' },
			{ permanent: false },
		)
		expect(result).toEqual({
			status: 'found',
			...KNOWN_POSTAL_CODES['CA:K1A 0B1'],
		})
	})

	test('sends a structured postcode query, with permanent only when asked', async () => {
		const urls = recordRequests()
		await geocodePostalCode(
			{ postalCode: '94103-1234', country: 'US' },
			{ permanent: true },
		)
		await geocodePostalCode(
			{ postalCode: 'M5V 3L9', country: 'CA' },
			{ permanent: false },
		)
		expect(urls).toHaveLength(2)
		const [us, ca] = urls as [URL, URL]
		expect(Object.fromEntries(us.searchParams)).toMatchObject({
			postcode: '94103',
			country: 'us',
			types: 'postcode',
			autocomplete: 'false',
			permanent: 'true',
		})
		expect(ca.searchParams.get('postcode')).toBe('M5V 3L9')
		expect(ca.searchParams.get('permanent')).toBe('false')
	})

	test('says not-found for a postal code Mapbox doesn’t know', async () => {
		const result = await geocodePostalCode(
			{ postalCode: '00000', country: 'US' },
			{ permanent: true },
		)
		expect(result).toEqual({ status: 'not-found' })
	})

	test('says not-found when Mapbox returns a different postal code', async () => {
		server.use(
			http.get(MAPBOX_FORWARD_URL, () =>
				HttpResponse.json({
					features: [
						{
							properties: {
								feature_type: 'postcode',
								name: '94110',
								coordinates: { latitude: 1, longitude: 2 },
							},
						},
					],
				}),
			),
		)
		const result = await geocodePostalCode(
			{ postalCode: '94103', country: 'US' },
			{ permanent: true },
		)
		expect(result).toEqual({ status: 'not-found' })
	})

	test("doesn't call Mapbox for a malformed postal code", async () => {
		const urls = recordRequests()
		const result = await geocodePostalCode(
			{ postalCode: 'nope', country: 'US' },
			{ permanent: true },
		)
		expect(result).toEqual({ status: 'not-found' })
		expect(urls).toHaveLength(0)
	})

	test('says unavailable when Mapbox returns an error', async () => {
		consoleError.mockImplementation(() => {})
		server.use(
			http.get(MAPBOX_FORWARD_URL, () =>
				HttpResponse.json({ message: 'Not Authorized' }, { status: 401 }),
			),
		)
		const result = await geocodePostalCode(
			{ postalCode: '94103', country: 'US' },
			{ permanent: true },
		)
		expect(result).toEqual({ status: 'unavailable' })
		expect(consoleError).toHaveBeenCalledTimes(1)
	})

	test('says unavailable when there is no token', async () => {
		consoleError.mockImplementation(() => {})
		delete process.env.MAPBOX_ACCESS_TOKEN
		const result = await geocodePostalCode(
			{ postalCode: '94103', country: 'US' },
			{ permanent: true },
		)
		expect(result).toEqual({ status: 'unavailable' })
	})
})

describe('prepareLocationForSave', () => {
	test('an empty postal code means no location', async () => {
		expect(await prepareLocationForSave({ country: 'CA' })).toEqual({
			ok: true,
			location: {
				postalCode: null,
				country: null,
				latitude: null,
				longitude: null,
			},
		})
	})

	test('stores the normalised code and its coordinates', async () => {
		expect(
			await prepareLocationForSave({ postalCode: 'm5v3l9', country: 'CA' }),
		).toEqual({
			ok: true,
			location: {
				postalCode: 'M5V 3L9',
				country: 'CA',
				...KNOWN_POSTAL_CODES['CA:M5V 3L9'],
			},
		})
	})

	test('explains an unknown code', async () => {
		const result = await prepareLocationForSave({
			postalCode: '00000',
			country: 'US',
		})
		expect(result).toEqual({
			ok: false,
			message: expect.stringMatching(/couldn't find 00000/i),
		})
	})
})

describe('reverseGeocodePostalCode', () => {
	test('finds the postal code at a point, with permanent geocoding', async () => {
		let requested: URL | undefined
		server.events.on('request:start', ({ request }) => {
			if (request.url.startsWith(MAPBOX_REVERSE_URL)) {
				requested = new URL(request.url)
			}
		})
		expect(
			await reverseGeocodePostalCode(
				{ latitude: 43.64, longitude: -79.39 },
				{ permanent: true },
			),
		).toEqual({ status: 'found', postalCode: 'M5V 3L9', country: 'CA' })
		server.events.removeAllListeners()
		expect(requested?.searchParams.get('permanent')).toBe('true')
		expect(requested?.searchParams.get('types')).toBe('postcode')
		expect(requested?.searchParams.get('country')).toBe('us,ca')
	})

	test('says not-found where there is no postal code', async () => {
		expect(
			await reverseGeocodePostalCode(
				{ latitude: 0, longitude: 0 },
				{ permanent: true },
			),
		).toEqual({ status: 'not-found' })
	})

	test('ignores countries we do not support', async () => {
		server.use(
			http.get(MAPBOX_REVERSE_URL, () =>
				HttpResponse.json({
					features: [
						{
							properties: {
								feature_type: 'postcode',
								name: '75001',
								context: { country: { country_code: 'FR' } },
							},
						},
					],
				}),
			),
		)
		expect(
			await reverseGeocodePostalCode(
				{ latitude: 48.86, longitude: 2.34 },
				{ permanent: true },
			),
		).toEqual({ status: 'not-found' })
	})

	test('is unavailable when Mapbox fails', async () => {
		consoleError.mockImplementation(() => {})
		server.use(
			http.get(
				MAPBOX_REVERSE_URL,
				() => new HttpResponse(null, { status: 500 }),
			),
		)
		expect(
			await reverseGeocodePostalCode(
				{ latitude: 37.77, longitude: -122.41 },
				{ permanent: false },
			),
		).toEqual({ status: 'unavailable' })
	})
})
