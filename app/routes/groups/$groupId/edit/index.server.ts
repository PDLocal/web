import { parseWithZod } from '@conform-to/zod'
import { invariantResponse } from '@epic-web/invariant'
import {
	MaxFileSizeExceededError,
	parseFormData,
} from '@mjackson/form-data-parser'
import { data } from 'react-router'
import { prisma } from '#app/utils/db.server.ts'
import { findNameClash } from '#app/utils/group-create.server.ts'
import { prepareLocationForSave } from '#app/utils/location.server.ts'
import {
	formatRadius,
	getLocationTerms,
	getPreferredLocale,
	groupRadiusIn,
	groupRadiusToMiles,
	NEARBY_RADIUS,
	normalizePostalCode,
	radiusToKm,
	type CountryCode,
} from '#app/utils/location.ts'
import { requireGroupOrganizer } from '#app/utils/permissions.server.ts'
import { uploadGroupImage } from '#app/utils/storage.server.ts'
import { redirectWithToast } from '#app/utils/toast.server.ts'
import { type Route } from './+types/index.ts'
import {
	EditGroupSchema,
	GROUP_IMAGE_MAX_SIZE,
	GROUP_IMAGE_MAX_SIZE_MESSAGE,
} from './edit-group-schema.ts'

/** Only the group's organizers can edit it (#11). */
export async function loader({ request, params }: Route.LoaderArgs) {
	await requireGroupOrganizer(request, params.groupId)
	const group = await prisma.group.findUnique({
		select: {
			id: true,
			name: true,
			description: true,
			postalCode: true,
			country: true,
			radius: true,
			image: { select: { objectKey: true, altText: true } },
		},
		where: { id: params.groupId },
	})
	invariantResponse(group, 'Group not found', { status: 404 })
	const { distanceUnit } = getLocationTerms(
		getPreferredLocale(request.headers.get('accept-language')),
	)
	return {
		group: {
			...group,
			country: group.country as CountryCode,
			radius: groupRadiusIn(group.radius, distanceUnit),
		},
	}
}

export async function action({ request, params }: Route.ActionArgs) {
	const { groupId } = params
	await requireGroupOrganizer(request, groupId)
	const { distanceUnit: unit } = getLocationTerms(
		getPreferredLocale(request.headers.get('accept-language')),
	)

	let formData: FormData
	try {
		formData = await parseFormData(request, {
			maxFileSize: GROUP_IMAGE_MAX_SIZE,
		})
	} catch (error) {
		// Without JavaScript nothing checks the size before it's sent.
		if (error instanceof MaxFileSizeExceededError) {
			return data(
				{
					result: {
						status: 'error' as const,
						error: { image: [GROUP_IMAGE_MAX_SIZE_MESSAGE] },
					},
				},
				{ status: 400 },
			)
		}
		throw error
	}

	const submission = parseWithZod(formData, { schema: EditGroupSchema })
	const fail = (fieldErrors?: Record<string, Array<string>>) =>
		data({ result: submission.reply({ fieldErrors }) }, { status: 400 })
	if (submission.status !== 'success') return fail()
	const {
		name,
		description,
		postalCode,
		country,
		radius,
		image,
		removeImage,
		imageAltText,
	} = submission.value

	const current = await prisma.group.findUniqueOrThrow({
		select: {
			postalCode: true,
			country: true,
			latitude: true,
			longitude: true,
			image: { select: { id: true } },
		},
		where: { id: groupId },
	})

	// Only look the location up again when it changed.
	let location = {
		postalCode: current.postalCode,
		country: current.country,
		latitude: current.latitude,
		longitude: current.longitude,
	}
	const sameLocation =
		country === current.country &&
		postalCode !== undefined &&
		normalizePostalCode(postalCode, country) === current.postalCode &&
		current.latitude !== null &&
		current.longitude !== null
	if (!sameLocation) {
		const prepared = await prepareLocationForSave({ postalCode, country })
		if (!prepared.ok) return fail({ postalCode: [prepared.message] })
		const found = prepared.location
		if (
			found.postalCode === null ||
			found.country === null ||
			found.latitude === null ||
			found.longitude === null
		) {
			return fail({ postalCode: ['Enter where the group meets'] })
		}
		location = {
			postalCode: found.postalCode,
			country: found.country,
			latitude: found.latitude,
			longitude: found.longitude,
		}
	}

	if (location.latitude !== null && location.longitude !== null) {
		const clash = await findNameClash(
			name,
			{ latitude: location.latitude, longitude: location.longitude },
			radiusToKm(NEARBY_RADIUS[unit], unit),
			{ exceptGroupId: groupId },
		)
		if (clash) {
			return fail({
				name: [
					`There's already a group called “${clash.name}” within ${formatRadius(NEARBY_RADIUS[unit], unit)}. Choose another name, for example one that says who the group is for.`,
				],
			})
		}
	}

	// Upload before the database change, so a failed upload changes nothing.
	const objectKey = image ? await uploadGroupImage(groupId, image) : null
	const altText = imageAltText || null

	const group = await prisma.$transaction(async ($prisma) => {
		if (objectKey || removeImage) {
			await $prisma.groupImage.deleteMany({ where: { groupId } })
		}
		return $prisma.group.update({
			where: { id: groupId },
			select: { id: true, name: true },
			data: {
				name,
				description: description || null,
				...location,
				radius: groupRadiusToMiles(radius, unit),
				image: objectKey
					? { create: { objectKey, altText } }
					: current.image && !removeImage
						? { update: { altText } }
						: undefined,
			},
		})
	})

	return redirectWithToast(`/groups/${group.id}`, {
		type: 'success',
		title: 'Changes saved',
		description: `${group.name} is up to date.`,
	})
}
