import { expect, test } from 'vitest'
import { splitFullName } from './provider.ts'

test('splitFullName splits at the first space', () => {
	expect(splitFullName('Kody Dodds')).toEqual({
		firstName: 'Kody',
		lastName: 'Dodds',
	})
	expect(splitFullName('  Mary Ann  Smith ')).toEqual({
		firstName: 'Mary',
		lastName: 'Ann  Smith',
	})
})

test('splitFullName handles a single name or no name', () => {
	expect(splitFullName('Cher')).toEqual({ firstName: 'Cher', lastName: '' })
	expect(splitFullName('')).toEqual({ firstName: '', lastName: '' })
	expect(splitFullName(undefined)).toEqual({ firstName: '', lastName: '' })
})
