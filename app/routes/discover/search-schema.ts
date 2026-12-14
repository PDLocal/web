import { z } from 'zod'
import {
	detectCountry,
	RADIUS_OPTIONS,
	type DistanceUnit,
} from '#app/utils/location.ts'

export const searchIntent = 'search'
export const joinIntent = 'join'

export const SEARCH_FROM = ['home', 'current', 'code'] as const
export type SearchFrom = (typeof SEARCH_FROM)[number]

/**
 * The find-a-group search form (#7). The radius choices depend on the unit,
 * which comes from the browser's locale, so the schema does too.
 */
export function createSearchSchema(unit: DistanceUnit) {
	const radiusChoices = RADIUS_OPTIONS[unit]
	return z
		.object({
			intent: z.literal(searchIntent),
			from: z.enum(SEARCH_FROM, {
				errorMap: () => ({ message: 'Choose where to look' }),
			}),
			code: z.string().trim().max(20).optional(),
			// Only for "my current location": filled in by the browser on submit.
			latitude: z.coerce.number().min(-90).max(90).optional(),
			longitude: z.coerce.number().min(-180).max(180).optional(),
			radius: z.coerce
				.number({ invalid_type_error: 'Choose how far to look' })
				.refine((radius) => radiusChoices.includes(radius), {
					message: 'Choose how far to look',
				}),
		})
		.superRefine((data, ctx) => {
			if (data.from === 'code' && !data.code) {
				ctx.addIssue({
					path: ['code'],
					code: 'custom',
					message: unit === 'mi' ? 'Enter a zip code' : 'Enter a postal code',
				})
			} else if (data.from === 'code' && !detectCountry(data.code ?? '')) {
				ctx.addIssue({
					path: ['code'],
					code: 'custom',
					message:
						'Enter a US zip code like 94103 or a Canadian postal code like K1A 0B1',
				})
			}
			if (
				data.from === 'current' &&
				(data.latitude === undefined || data.longitude === undefined)
			) {
				ctx.addIssue({
					path: ['from'],
					code: 'custom',
					message:
						"We didn't get your location from your browser. Try again, or search by code instead.",
				})
			}
		})
}

export type SearchQuery = z.infer<ReturnType<typeof createSearchSchema>>
