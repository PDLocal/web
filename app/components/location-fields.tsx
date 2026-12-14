import {
	getInputProps,
	getSelectProps,
	type FieldMetadata,
} from '@conform-to/react'
import { useId } from 'react'
import { COUNTRIES } from '#app/utils/location.ts'
import { useLocationTerms } from '#app/utils/request-info.ts'
import { ErrorList, Field } from './forms.tsx'
import { Label } from './ui/label.tsx'

/**
 * The optional location fields: a country and a postal code, never a street
 * address (#34). Use with a form whose schema spreads `locationFormFields`.
 */
export function LocationFields({
	country,
	postalCode,
	legend = 'Your location (optional)',
}: {
	country: FieldMetadata<string | undefined>
	postalCode: FieldMetadata<string | undefined>
	legend?: string
}) {
	const terms = useLocationTerms()
	const helpId = useId()
	const countryErrorId = country.errors?.length
		? `${country.id}-error`
		: undefined

	return (
		<fieldset className="mb-2" aria-describedby={helpId}>
			<legend className="text-body-md font-semibold">{legend}</legend>
			<p id={helpId} className="text-body-xs text-muted-foreground mt-1 mb-4">
				We use your {terms.postalCodeNoun} to find groups near you. We never ask
				for your street address.
			</p>
			<div className="mb-4">
				<Label htmlFor={country.id}>Country</Label>
				<select
					{...getSelectProps(country)}
					autoComplete="country"
					aria-invalid={countryErrorId ? true : undefined}
					aria-describedby={countryErrorId}
					className="border-input bg-background focus-visible:ring-ring mt-2 flex h-12 w-full rounded-md border px-3 text-base focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-hidden"
				>
					{COUNTRIES.map((c) => (
						<option key={c.code} value={c.code}>
							{c.name}
						</option>
					))}
				</select>
				{countryErrorId ? (
					<div className="px-4 pt-1">
						<ErrorList id={countryErrorId} errors={country.errors} />
					</div>
				) : null}
			</div>
			<Field
				labelProps={{ htmlFor: postalCode.id, children: terms.postalCodeLabel }}
				inputProps={{
					...getInputProps(postalCode, { type: 'text' }),
					autoComplete: 'postal-code',
					autoCapitalize: 'characters',
					spellCheck: false,
					className: 'h-12 mt-2',
				}}
				errors={postalCode.errors}
			/>
		</fieldset>
	)
}
