/**
 * Location helpers shared by the server and the browser (#34).
 *
 * We store a postal code and country for users and groups, never a street
 * address, plus the latitude and longitude geocoded from them. Only the US and
 * Canada are supported for now.
 */
import { z } from 'zod'

export const COUNTRIES = [
	{ code: 'US', name: 'United States' },
	{ code: 'CA', name: 'Canada' },
] as const

export type CountryCode = (typeof COUNTRIES)[number]['code']

export const COUNTRY_CODES = COUNTRIES.map((c) => c.code) as [
	CountryCode,
	...CountryCode[],
]

export function getCountryName(code: string) {
	return COUNTRIES.find((c) => c.code === code)?.name ?? code
}

export function isCountryCode(value: unknown): value is CountryCode {
	return COUNTRY_CODES.includes(value as CountryCode)
}

// US: 12345 or 12345-6789. Canada: A1A 1A1 (D, F, I, O, Q and U are never
// used, and W and Z never start a code).
const US_ZIP = /^\d{5}(?:-?\d{4})?$/
const CA_POSTAL =
	/^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z] ?\d[ABCEGHJ-NPRSTV-Z]\d$/

/**
 * Puts a postal code in the form we store: "12345" or "12345-6789" for the
 * US, "A1A 1A1" for Canada. Returns null if it isn't valid for the country.
 */
export function normalizePostalCode(
	input: string,
	country: CountryCode,
): string | null {
	const trimmed = input.trim().toUpperCase().replace(/\s+/g, ' ')
	if (country === 'US') {
		if (!US_ZIP.test(trimmed)) return null
		const digits = trimmed.replace('-', '')
		return digits.length === 9
			? `${digits.slice(0, 5)}-${digits.slice(5)}`
			: digits
	}
	if (!CA_POSTAL.test(trimmed)) return null
	const compact = trimmed.replace(' ', '')
	return `${compact.slice(0, 3)} ${compact.slice(3)}`
}

/**
 * Works out the country from a postal code's format, so a search form doesn't
 * need a country picker. Returns null if it fits neither country.
 */
export function detectCountry(input: string): CountryCode | null {
	if (normalizePostalCode(input, 'US')) return 'US'
	if (normalizePostalCode(input, 'CA')) return 'CA'
	return null
}

/**
 * The optional location fields of a form. Spread these into a form's schema
 * and add `refineLocation` to it. Leaving the postal code empty means "no
 * location", whatever the country says.
 */
export const locationFormFields = {
	country: z.enum(COUNTRY_CODES).default('US'),
	postalCode: z
		.string()
		.trim()
		.max(20, { message: 'That code is too long' })
		.optional(),
}

export function postalCodeFormatMessage(country: CountryCode) {
	return country === 'US'
		? 'Enter a 5-digit zip code, like 94103'
		: 'Enter a postal code like K1A 0B1'
}

/** Checks the postal code's format for the chosen country. */
export function refineLocation(
	{ country, postalCode }: { country: CountryCode; postalCode?: string },
	ctx: z.RefinementCtx,
) {
	if (postalCode && !normalizePostalCode(postalCode, country)) {
		ctx.addIssue({
			path: ['postalCode'],
			code: 'custom',
			message: postalCodeFormatMessage(country),
		})
	}
}

// ---------------------------------------------------------------------------
// Locale: wording and units follow the browser's locale (#34). A US locale
// says "zip code" and uses miles; every other locale says "postal code" and
// uses kilometres.
// ---------------------------------------------------------------------------

/**
 * Picks the browser's preferred locale out of an Accept-Language header, for
 * example "en-CA" from "en-CA,en;q=0.9". Returns null when there's none.
 */
export function getPreferredLocale(acceptLanguage: string | null) {
	const first = acceptLanguage?.split(',')[0]?.split(';')[0]?.trim()
	return first && first !== '*' ? first : null
}

/**
 * True for a US locale. A missing locale, and plain "en" with no region,
 * count as US: browsers in the US almost always send "en-US", and the US is
 * where most of our users are.
 */
export function isUSLocale(locale: string | null | undefined) {
	if (!locale) return true
	const [language, ...rest] = locale.split(/[-_]/)
	const region = rest.find((part) => /^[A-Za-z]{2}$/.test(part))
	if (!region) return language?.toLowerCase() === 'en'
	return region.toUpperCase() === 'US'
}

export type DistanceUnit = 'mi' | 'km'

export function getLocationTerms(locale: string | null | undefined) {
	const us = isUSLocale(locale)
	return {
		/** "Zip code" or "Postal code", for labels */
		postalCodeLabel: us ? 'Zip code' : 'Postal code',
		/** "zip code" or "postal code", for use mid-sentence */
		postalCodeNoun: us ? 'zip code' : 'postal code',
		distanceUnit: (us ? 'mi' : 'km') as DistanceUnit,
		/** The country to preselect on a form */
		defaultCountry: (/[-_]CA\b/i.test(locale ?? '')
			? 'CA'
			: 'US') as CountryCode,
	}
}

// ---------------------------------------------------------------------------
// Distance. Stored and compared in kilometres; converted only for display.
// ---------------------------------------------------------------------------

export type Coordinates = { latitude: number; longitude: number }

const EARTH_RADIUS_KM = 6371.0088
const KM_PER_MILE = 1.609344

/** Great-circle (haversine) distance between two points, in kilometres. */
export function distanceKm(a: Coordinates, b: Coordinates) {
	const toRadians = (degrees: number) => (degrees * Math.PI) / 180
	const dLat = toRadians(b.latitude - a.latitude)
	const dLon = toRadians(b.longitude - a.longitude)
	const h =
		Math.sin(dLat / 2) ** 2 +
		Math.cos(toRadians(a.latitude)) *
			Math.cos(toRadians(b.latitude)) *
			Math.sin(dLon / 2) ** 2
	return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

export function milesToKm(miles: number) {
	return miles * KM_PER_MILE
}

export function kmToMiles(km: number) {
	return km / KM_PER_MILE
}

/**
 * The search radius choices for each unit (#7). The km choices are round
 * numbers near the mile ones (5, 10 and 20 miles are about 8, 16 and 32 km).
 */
export const RADIUS_OPTIONS: Record<DistanceUnit, readonly number[]> = {
	mi: [5, 10, 20],
	km: [10, 15, 30],
}

export const DEFAULT_RADIUS: Record<DistanceUnit, number> = { mi: 10, km: 15 }

/**
 * What counts as "near": the widest search radius. Used when starting a group
 * (#33) to show groups that already exist nearby and to stop two groups with
 * the same name in the same area.
 */
export const NEARBY_RADIUS: Record<DistanceUnit, number> = {
	mi: Math.max(...RADIUS_OPTIONS.mi),
	km: Math.max(...RADIUS_OPTIONS.km),
}

/** Converts a radius in the given unit to kilometres. */
export function radiusToKm(radius: number, unit: DistanceUnit) {
	return unit === 'mi' ? milesToKm(radius) : radius
}

/** A group's radius is stored in whole miles; this is it in the reader's unit. */
export function groupRadiusIn(radiusMiles: number, unit: DistanceUnit) {
	return unit === 'mi'
		? radiusMiles
		: Math.max(1, Math.round(milesToKm(radiusMiles)))
}

/** A radius entered in the reader's unit, as whole miles for storing. */
export function groupRadiusToMiles(radius: number, unit: DistanceUnit) {
	return unit === 'mi' ? radius : Math.max(1, Math.round(kmToMiles(radius)))
}

/** "10 miles" or "15 km" */
export function formatRadius(radius: number, unit: DistanceUnit) {
	if (unit === 'km') return `${radius} km`
	return `${radius} ${radius === 1 ? 'mile' : 'miles'}`
}

/** A distance for people to read, such as "about 4 miles" or "about 6 km". */
export function formatDistance(km: number, unit: DistanceUnit) {
	const value = unit === 'mi' ? kmToMiles(km) : km
	if (value < 1) return unit === 'mi' ? 'less than 1 mile' : 'less than 1 km'
	const rounded = Math.round(value)
	if (unit === 'km') return `about ${rounded} km`
	return `about ${rounded} ${rounded === 1 ? 'mile' : 'miles'}`
}
