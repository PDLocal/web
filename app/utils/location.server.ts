import { geocodePostalCode } from './geocode.server.ts'
import { normalizePostalCode, type CountryCode } from './location.ts'

export type StoredLocation = {
	postalCode: string | null
	country: CountryCode | null
	latitude: number | null
	longitude: number | null
}

export const NO_LOCATION: StoredLocation = {
	postalCode: null,
	country: null,
	latitude: null,
	longitude: null,
}

/**
 * Prepares a location from a form for saving on a user or group: normalises
 * the postal code and geocodes it with Mapbox permanent geocoding, since we
 * store the coordinates. An empty postal code means "no location".
 *
 * Returns an error message for the postal code field when it can't be saved.
 */
export async function prepareLocationForSave({
	postalCode,
	country,
}: {
	postalCode?: string
	country: CountryCode
}): Promise<
	{ ok: true; location: StoredLocation } | { ok: false; message: string }
> {
	if (!postalCode) return { ok: true, location: NO_LOCATION }
	const normalized = normalizePostalCode(postalCode, country)
	if (!normalized) {
		return { ok: false, message: 'Check the code and the country' }
	}
	const result = await geocodePostalCode(
		{ postalCode: normalized, country },
		{ permanent: true },
	)
	switch (result.status) {
		case 'found':
			return {
				ok: true,
				location: {
					postalCode: normalized,
					country,
					latitude: result.latitude,
					longitude: result.longitude,
				},
			}
		case 'not-found':
			return {
				ok: false,
				message: `We couldn't find ${normalized}. Check the code and the country.`,
			}
		case 'unavailable':
			return {
				ok: false,
				message:
					"We can't look up locations right now. Please try again later, or leave this empty for now.",
			}
	}
}
