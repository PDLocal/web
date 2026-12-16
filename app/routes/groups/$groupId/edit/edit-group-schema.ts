import { z } from 'zod'
import {
	groupDetailsFields,
	refineGroupLocation,
} from '../../new/new-group-schema.ts'

export const GROUP_IMAGE_MAX_SIZE = 1024 * 1024 * 3 // 3MB
export const GROUP_IMAGE_MAX_SIZE_MESSAGE = 'Choose an image smaller than 3MB'
export const IMAGE_ALT_TEXT_MAX = 200
/** In the reader's unit, miles or km: a city group might pick 5, a rural one 50. */
export const GROUP_RADIUS_MIN = 1
export const GROUP_RADIUS_MAX = 100

export const EditGroupSchema = z
	.object({
		...groupDetailsFields,
		radius: z
			.number({
				required_error: 'Enter how far the group reaches',
				invalid_type_error: 'Enter a whole number',
			})
			.int({ message: 'Enter a whole number' })
			.min(GROUP_RADIUS_MIN, { message: `Use at least ${GROUP_RADIUS_MIN}` })
			.max(GROUP_RADIUS_MAX, { message: `Use at most ${GROUP_RADIUS_MAX}` }),
		// Empty when the organizer doesn't choose a new image.
		image: z
			.instanceof(File)
			.optional()
			.refine((file) => !file || file.type.startsWith('image/'), {
				message: 'Choose an image file, like a photo or a logo',
			})
			.refine((file) => !file || file.size <= GROUP_IMAGE_MAX_SIZE, {
				message: GROUP_IMAGE_MAX_SIZE_MESSAGE,
			}),
		removeImage: z.boolean().optional(),
		imageAltText: z
			.string()
			.trim()
			.max(IMAGE_ALT_TEXT_MAX, {
				message: `Use at most ${IMAGE_ALT_TEXT_MAX} characters`,
			})
			.optional(),
	})
	.superRefine(refineGroupLocation)
