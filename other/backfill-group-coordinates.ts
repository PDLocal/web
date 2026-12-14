/**
 * Geocodes every group that has a postal code but no coordinates (#34).
 * Groups made before #34 have none. It's safe to run more than once: groups
 * that already have coordinates are skipped.
 *
 *   npx tsx other/backfill-group-coordinates.ts          # make the changes
 *   npx tsx other/backfill-group-coordinates.ts --dry-run # only list them
 *
 * It uses DATABASE_URL and MAPBOX_ACCESS_TOKEN from .env. With a "MOCK_" token
 * the coordinates come from the mocks, so use a real token for real data.
 */
import 'dotenv/config'
import { prisma } from '#app/utils/db.server.ts'
import { geocodePostalCode } from '#app/utils/geocode.server.ts'
import { isCountryCode } from '#app/utils/location.ts'

const dryRun = process.argv.includes('--dry-run')

// A mock token: let the MSW mocks answer, as they do in the dev server.
const mocks = process.env.MAPBOX_ACCESS_TOKEN?.startsWith('MOCK_')
	? await import('#tests/mocks/index.ts')
	: null

const groups = await prisma.group.findMany({
	select: { id: true, name: true, postalCode: true, country: true },
	where: { OR: [{ latitude: null }, { longitude: null }] },
})

console.info(
	`${groups.length} group(s) without coordinates${dryRun ? ' (dry run)' : ''}`,
)

let updated = 0
for (const group of groups) {
	const label = `${group.name} (${group.id}): ${group.postalCode}, ${group.country}`
	if (!isCountryCode(group.country)) {
		console.warn(`Skipped ${label}: unsupported country`)
		continue
	}
	if (dryRun) {
		console.info(`Would geocode ${label}`)
		continue
	}
	const result = await geocodePostalCode(
		{ postalCode: group.postalCode, country: group.country },
		{ permanent: true },
	)
	if (result.status !== 'found') {
		console.warn(`Skipped ${label}: ${result.status}`)
		continue
	}
	await prisma.group.update({
		where: { id: group.id },
		data: { latitude: result.latitude, longitude: result.longitude },
	})
	updated++
	console.info(`Geocoded ${label}`)
}

console.info(`Done: ${updated} updated`)
await prisma.$disconnect()
mocks?.server.close()
process.exit(0)

// The mocks live under tests/, which app code may not import.
/*
eslint
	no-restricted-imports: "off",
*/
