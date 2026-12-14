import { describe, expect, test } from 'vitest'
import {
	detectCountry,
	distanceKm,
	formatDistance,
	getLocationTerms,
	getPreferredLocale,
	isUSLocale,
	milesToKm,
	normalizePostalCode,
} from './location.ts'

describe('normalizePostalCode', () => {
	test('accepts US zip codes, with or without ZIP+4', () => {
		expect(normalizePostalCode('94103', 'US')).toBe('94103')
		expect(normalizePostalCode(' 94103 ', 'US')).toBe('94103')
		expect(normalizePostalCode('94103-1234', 'US')).toBe('94103-1234')
		expect(normalizePostalCode('941031234', 'US')).toBe('94103-1234')
	})

	test('rejects malformed US zip codes', () => {
		for (const bad of ['9410', '941033', 'ABCDE', '94103-12', '']) {
			expect(normalizePostalCode(bad, 'US')).toBeNull()
		}
	})

	test('accepts Canadian postal codes in any case, with or without the space', () => {
		expect(normalizePostalCode('K1A 0B1', 'CA')).toBe('K1A 0B1')
		expect(normalizePostalCode('k1a0b1', 'CA')).toBe('K1A 0B1')
		expect(normalizePostalCode('  m5v   3l9 ', 'CA')).toBe('M5V 3L9')
	})

	test('rejects malformed Canadian postal codes', () => {
		// D, F, I, O, Q and U are never used; W and Z never come first.
		for (const bad of ['K1A 0B', 'D1A 0B1', 'W1A 0B1', 'K1O 0B1', '94103']) {
			expect(normalizePostalCode(bad, 'CA')).toBeNull()
		}
	})

	test("doesn't mix up the countries", () => {
		expect(normalizePostalCode('K1A 0B1', 'US')).toBeNull()
		expect(normalizePostalCode('94103', 'CA')).toBeNull()
	})
})

test('detectCountry works out the country from the format', () => {
	expect(detectCountry('94103')).toBe('US')
	expect(detectCountry('94103-1234')).toBe('US')
	expect(detectCountry('k1a 0b1')).toBe('CA')
	expect(detectCountry('SW1A 1AA')).toBeNull()
	expect(detectCountry('')).toBeNull()
})

describe('locale', () => {
	test('getPreferredLocale takes the first Accept-Language entry', () => {
		expect(getPreferredLocale('en-CA,en;q=0.9,fr;q=0.8')).toBe('en-CA')
		expect(getPreferredLocale('fr-CA')).toBe('fr-CA')
		expect(getPreferredLocale('*')).toBeNull()
		expect(getPreferredLocale(null)).toBeNull()
	})

	test('isUSLocale', () => {
		expect(isUSLocale('en-US')).toBe(true)
		expect(isUSLocale('es-US')).toBe(true)
		expect(isUSLocale('en')).toBe(true)
		expect(isUSLocale(null)).toBe(true)
		expect(isUSLocale('en-CA')).toBe(false)
		expect(isUSLocale('fr-CA')).toBe(false)
		expect(isUSLocale('en-GB')).toBe(false)
		expect(isUSLocale('fr')).toBe(false)
		expect(isUSLocale('zh-Hant-TW')).toBe(false)
	})

	test('a US locale gets "zip code" and miles', () => {
		expect(getLocationTerms('en-US')).toEqual({
			postalCodeLabel: 'Zip code',
			postalCodeNoun: 'zip code',
			distanceUnit: 'mi',
			defaultCountry: 'US',
		})
	})

	test('a Canadian locale gets "postal code", km and Canada preselected', () => {
		expect(getLocationTerms('fr-CA')).toEqual({
			postalCodeLabel: 'Postal code',
			postalCodeNoun: 'postal code',
			distanceUnit: 'km',
			defaultCountry: 'CA',
		})
	})
})

describe('distance', () => {
	test('distanceKm matches known distances', () => {
		const sanFrancisco = { latitude: 37.7749, longitude: -122.4194 }
		const losAngeles = { latitude: 34.0522, longitude: -118.2437 }
		// About 559 km as the crow flies.
		expect(distanceKm(sanFrancisco, losAngeles)).toBeCloseTo(559, -1)
		expect(distanceKm(sanFrancisco, sanFrancisco)).toBe(0)
	})

	test('formatDistance rounds and uses the right unit', () => {
		expect(formatDistance(milesToKm(4.4), 'mi')).toBe('about 4 miles')
		expect(formatDistance(milesToKm(1.2), 'mi')).toBe('about 1 mile')
		expect(formatDistance(milesToKm(0.5), 'mi')).toBe('less than 1 mile')
		expect(formatDistance(6.4, 'km')).toBe('about 6 km')
		expect(formatDistance(0.3, 'km')).toBe('less than 1 km')
	})
})
