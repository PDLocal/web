import { type Strategy } from 'remix-auth/strategy'
import { type Timings } from '../timing.server.ts'

// Define a user type for cleaner typing
export type ProviderUser = {
	id: string | number
	email: string
	username?: string
	name?: string
	firstName?: string
	lastName?: string
	imageUrl?: string
}

export interface AuthProvider {
	getAuthStrategy(): Strategy<ProviderUser, any> | null
	handleMockAction(request: Request): Promise<void>
	resolveConnectionData(
		providerId: string,
		options?: { timings?: Timings },
	): Promise<{
		displayName: string
		link?: string | null
	}>
}

export const normalizeEmail = (s: string) => s.toLowerCase()

/**
 * Split a provider's single "full name" into first and last name, for
 * prefilling onboarding. "Kody Dodds" -> { firstName: 'Kody', lastName: 'Dodds' }.
 * Everything after the first space is the last name; the user can fix it.
 */
export function splitFullName(name: string | undefined) {
	const trimmed = name?.trim() ?? ''
	const space = trimmed.indexOf(' ')
	if (space === -1) return { firstName: trimmed, lastName: '' }
	return {
		firstName: trimmed.slice(0, space),
		lastName: trimmed.slice(space + 1).trim(),
	}
}
