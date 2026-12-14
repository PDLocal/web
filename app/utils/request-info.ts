import { invariant } from '@epic-web/invariant'
import { useRouteLoaderData } from 'react-router'
import { type loader as rootLoader } from '#app/root.tsx'
import { getLocationTerms } from './location.ts'

/**
 * @returns the request info from the root loader (throws an error if it does not exist)
 */
export function useRequestInfo() {
	const maybeRequestInfo = useOptionalRequestInfo()
	invariant(maybeRequestInfo, 'No requestInfo found in root loader')

	return maybeRequestInfo
}

export function useOptionalRequestInfo() {
	const data = useRouteLoaderData<typeof rootLoader>('root')

	return data?.requestInfo
}

/**
 * Wording and units for locations, from the browser's locale: "zip code" and
 * miles for a US locale, "postal code" and km otherwise.
 */
export function useLocationTerms() {
	return getLocationTerms(useOptionalRequestInfo()?.locale)
}
