import {
	getFormProps,
	getInputProps,
	getTextareaProps,
	useForm,
} from '@conform-to/react'
import { getZodConstraint, parseWithZod } from '@conform-to/zod'
import { type SEOHandle } from '@nasa-gcn/remix-seo'
import { Img } from 'openimg/react'
import { useId, useRef, useState } from 'react'
import { Form, Link, useNavigation } from 'react-router'
import { GeneralErrorBoundary } from '#app/components/error-boundary.tsx'
import {
	CheckboxField,
	ErrorList,
	Field,
	TextareaField,
} from '#app/components/forms.tsx'
import { LocationFields } from '#app/components/location-fields.tsx'
import { Button } from '#app/components/ui/button.tsx'
import { StatusButton } from '#app/components/ui/status-button.tsx'
import { getGroupImgSrc } from '#app/utils/misc.tsx'
import { useLocationTerms } from '#app/utils/request-info.ts'
import {
	GROUP_DESCRIPTION_MAX,
	GROUP_NAME_MAX,
} from '../../new/new-group-schema.ts'
import { type Route } from './+types/index.ts'
import {
	EditGroupSchema,
	GROUP_RADIUS_MAX,
	GROUP_RADIUS_MIN,
	IMAGE_ALT_TEXT_MAX,
} from './edit-group-schema.ts'

export { action, loader } from './index.server.ts'

export const handle: SEOHandle = {
	getSitemapEntries: () => null,
}

export const meta: Route.MetaFunction = ({ data }) => [
	{ title: `Edit ${data?.group.name ?? 'group'} | PD Local` },
]

export default function EditGroupRoute({
	loaderData,
	actionData,
}: Route.ComponentProps) {
	const { group } = loaderData
	const terms = useLocationTerms()
	const navigation = useNavigation()
	const isSaving = navigation.state === 'submitting'
	const radiusHelpId = useId()

	const [form, fields] = useForm({
		id: 'edit-group',
		constraint: getZodConstraint(EditGroupSchema),
		lastResult: actionData?.result,
		defaultValue: {
			name: group.name,
			description: group.description ?? '',
			country: group.country,
			postalCode: group.postalCode,
			radius: String(group.radius),
			imageAltText: group.image?.altText ?? '',
		},
		onValidate({ formData }) {
			return parseWithZod(formData, { schema: EditGroupSchema })
		},
		shouldRevalidate: 'onBlur',
	})

	return (
		<main className="container max-w-2xl py-12">
			<h1 className="text-h2 break-words">Edit {group.name}</h1>
			<Form
				method="POST"
				encType="multipart/form-data"
				className="mt-8"
				{...getFormProps(form)}
			>
				<Field
					labelProps={{ htmlFor: fields.name.id, children: 'Group name' }}
					inputProps={{
						...getInputProps(fields.name, { type: 'text' }),
						maxLength: GROUP_NAME_MAX,
						autoComplete: 'off',
						className: 'h-12 mt-2',
					}}
					errors={fields.name.errors}
				/>
				<TextareaField
					labelProps={{
						htmlFor: fields.description.id,
						children: 'Description (optional)',
					}}
					textareaProps={{
						...getTextareaProps(fields.description),
						maxLength: GROUP_DESCRIPTION_MAX,
						rows: 5,
						placeholder: 'Who is the group for, and when does it meet?',
						className: 'mt-2',
					}}
					errors={fields.description.errors}
				/>
				<LocationFields
					country={fields.country}
					postalCode={fields.postalCode}
					legend="Where does the group meet?"
					help={`People near this ${terms.postalCodeNoun} will be able to find the group.`}
				/>

				<Field
					labelProps={{
						htmlFor: fields.radius.id,
						children: `How far does the group reach? (${terms.distanceUnit === 'mi' ? 'miles' : 'km'})`,
					}}
					inputProps={{
						...getInputProps(fields.radius, { type: 'number' }),
						min: GROUP_RADIUS_MIN,
						max: GROUP_RADIUS_MAX,
						step: 1,
						inputMode: 'numeric',
						className: 'h-12 mt-2 max-w-40',
						'aria-describedby': fields.radius.errors?.length
							? `${radiusHelpId} ${fields.radius.id}-error`
							: radiusHelpId,
					}}
					errors={fields.radius.errors}
				/>
				<p
					id={radiusHelpId}
					className="text-body-xs text-muted-foreground -mt-6 mb-4 px-4"
				>
					A group in a city might reach 5, a rural group 50.
				</p>

				<GroupImageFields group={group} fields={fields} />

				<ErrorList errors={form.errors} id={form.errorId} />
				<StatusButton
					type="submit"
					size="lg"
					className="mt-6 min-h-14 w-full text-lg"
					status={isSaving ? 'pending' : (form.status ?? 'idle')}
					disabled={isSaving}
				>
					Save changes
				</StatusButton>
				<Button
					asChild
					variant="outline"
					size="lg"
					className="mt-4 min-h-14 w-full text-lg"
				>
					<Link to={`/groups/${group.id}`}>Cancel</Link>
				</Button>
			</Form>
		</main>
	)
}

type EditGroupFields = ReturnType<
	typeof useForm<{
		image?: File
		removeImage?: boolean
		imageAltText?: string
	}>
>[1]

/**
 * The group's photo or logo: what's there now, or a preview of the one just
 * chosen, a way to choose one, and its description for screen readers.
 */
function GroupImageFields({
	group,
	fields,
}: {
	group: Route.ComponentProps['loaderData']['group']
	fields: EditGroupFields
}) {
	const helpId = useId()
	const chosenId = useId()
	const inputRef = useRef<HTMLInputElement>(null)
	const [newImage, setNewImage] = useState<{ src: string; name: string }>()
	const altTextHelpId = `${fields.imageAltText.id}-help`

	return (
		<fieldset className="mt-4 mb-2" aria-describedby={helpId}>
			<legend className="text-body-md font-semibold">
				Group image (optional)
			</legend>
			<p id={helpId} className="text-body-xs text-muted-foreground mt-1 mb-4">
				A group photo or a logo. It shows at the top of the group's page.
			</p>

			{newImage ? (
				<img
					src={newImage.src}
					alt="Preview of the new image"
					className="aspect-video w-full rounded-3xl object-cover"
				/>
			) : group.image ? (
				<Img
					src={getGroupImgSrc(group.image.objectKey)}
					alt={group.image.altText ?? `${group.name} group`}
					className="aspect-video w-full rounded-3xl object-cover"
					width={1280}
					height={720}
				/>
			) : (
				<div className="bg-muted text-body-sm text-muted-foreground flex aspect-video w-full items-center justify-center rounded-3xl">
					No image yet
				</div>
			)}

			<p id={chosenId} role="status" className="text-body-sm mt-3">
				{newImage ? `New image: ${newImage.name}. Saved when you save.` : ''}
			</p>

			<div className="mt-3 flex flex-wrap gap-4">
				<input
					{...getInputProps(fields.image, { type: 'file' })}
					ref={inputRef}
					accept="image/*"
					className="peer sr-only"
					onChange={(event) => {
						const file = event.currentTarget.files?.[0]
						if (!file) return setNewImage(undefined)
						const reader = new FileReader()
						reader.onload = () =>
							setNewImage({ src: String(reader.result), name: file.name })
						reader.readAsDataURL(file)
					}}
				/>
				{/* The label is the visible control; focus on the hidden input
				    shows on it. */}
				<Button
					asChild
					variant="secondary"
					size="lg"
					className="min-h-12 cursor-pointer peer-focus-visible:ring-2"
				>
					<label htmlFor={fields.image.id}>
						{newImage || group.image
							? 'Choose a different image'
							: 'Choose an image'}
					</label>
				</Button>
				{newImage ? (
					<Button
						type="button"
						variant="outline"
						size="lg"
						className="min-h-12"
						onClick={() => {
							if (inputRef.current) inputRef.current.value = ''
							setNewImage(undefined)
						}}
					>
						{group.image ? 'Keep the current image' : "Don't add an image"}
					</Button>
				) : null}
			</div>
			<div className="px-4 pt-1 pb-3">
				<ErrorList id={fields.image.errorId} errors={fields.image.errors} />
			</div>

			{group.image && !newImage ? (
				<CheckboxField
					labelProps={{
						htmlFor: fields.removeImage.id,
						children: 'Remove the image',
					}}
					buttonProps={getInputProps(fields.removeImage, {
						type: 'checkbox',
					})}
					errors={fields.removeImage.errors}
				/>
			) : null}

			<Field
				className="mt-2"
				labelProps={{
					htmlFor: fields.imageAltText.id,
					children: 'Describe the image (optional)',
				}}
				inputProps={{
					...getInputProps(fields.imageAltText, { type: 'text' }),
					maxLength: IMAGE_ALT_TEXT_MAX,
					autoComplete: 'off',
					className: 'h-12 mt-2',
					// The help text, and the error when there is one (Field's own
					// aria-describedby would otherwise be replaced).
					'aria-describedby': fields.imageAltText.errors?.length
						? `${altTextHelpId} ${fields.imageAltText.id}-error`
						: altTextHelpId,
				}}
				errors={fields.imageAltText.errors}
			/>
			<p
				id={altTextHelpId}
				className="text-body-xs text-muted-foreground -mt-6 mb-4 px-4"
			>
				For people who can't see it, like "Our walking group at Edgewater Park".
				Screen readers read this out.
			</p>
		</fieldset>
	)
}

export function ErrorBoundary() {
	return (
		<GeneralErrorBoundary
			statusHandlers={{
				403: () => (
					<div className="flex flex-col items-center gap-4 text-center">
						<h1>Only the group's organizers can edit it.</h1>
						<Link to="/" className="text-body-md underline">
							Go to the home page
						</Link>
					</div>
				),
				404: () => <p>We couldn't find that group.</p>,
			}}
		/>
	)
}
