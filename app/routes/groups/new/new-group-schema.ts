import { z } from 'zod'
import {
	locationFormFields,
	refineLocation,
	postalCodeFormatMessage,
	type CountryCode,
} from '#app/utils/location.ts'
import { SEARCH_FROM } from '../../discover/search-schema.ts'

/** From /discover's results: where the search looked. */
export const startIntent = 'start'
/** "Start a new group anyway", after seeing the groups nearby. */
export const showFormIntent = 'show-form'
/** The form itself. */
export const createIntent = 'create'

export const GROUP_NAME_MAX = 80
export const GROUP_DESCRIPTION_MAX = 1000

export const StartSchema = z.object({
	intent: z.literal(startIntent),
	from: z.enum(SEARCH_FROM),
	code: z.string().trim().max(20).optional(),
	latitude: z.coerce.number().min(-90).max(90).optional(),
	longitude: z.coerce.number().min(-180).max(180).optional(),
})

export const ShowFormSchema = z.object({
	intent: z.literal(showFormIntent),
	...locationFormFields,
})

/** The name, description and location rules, shared with editing a group. */
export const groupDetailsFields = {
	name: z
		.string({ required_error: 'Give your group a name' })
		.trim()
		.min(3, { message: 'Use at least 3 characters' })
		.max(GROUP_NAME_MAX, {
			message: `Use at most ${GROUP_NAME_MAX} characters`,
		}),
	description: z
		.string()
		.trim()
		.max(GROUP_DESCRIPTION_MAX, {
			message: `Use at most ${GROUP_DESCRIPTION_MAX} characters`,
		})
		.optional(),
	...locationFormFields,
}

/** A group always has a location: that's how people find it. */
export function refineGroupLocation(
	data: { country: CountryCode; postalCode?: string },
	ctx: z.RefinementCtx,
) {
	if (!data.postalCode) {
		ctx.addIssue({
			path: ['postalCode'],
			code: 'custom',
			message: postalCodeFormatMessage(data.country),
		})
		return
	}
	refineLocation(data, ctx)
}

export const CreateGroupSchema = z
	.object({
		intent: z.literal(createIntent),
		...groupDetailsFields,
	})
	.superRefine(refineGroupLocation)
