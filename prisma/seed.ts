import { prisma } from '#app/utils/db.server.ts'
import { MOCK_CODE_GOOGLE } from '#app/utils/providers/constants.ts'
import { createPassword, createUser, getUserImages } from '#tests/db-utils.ts'
import { insertGoogleUser } from '#tests/mocks/google.ts'

async function seed() {
	console.log('🌱 Seeding...')
	console.time(`🌱 Database has been seeded`)

	const totalUsers = 5
	console.time(`👤 Created ${totalUsers} users...`)
	const userImages = await getUserImages()
	const userIds: Array<string> = []

	for (let index = 0; index < totalUsers; index++) {
		const userData = createUser()
		const user = await prisma.user.create({
			select: { id: true },
			data: {
				...userData,
				password: { create: createPassword(userData.email) },
				roles: { connect: { name: 'user' } },
			},
		})
		userIds.push(user.id)

		// Upload user profile image
		const userImage = userImages[index % userImages.length]
		if (userImage) {
			await prisma.userImage.create({
				data: {
					userId: user.id,
					objectKey: userImage.objectKey,
				},
			})
		}
	}
	console.timeEnd(`👤 Created ${totalUsers} users...`)

	console.time(`🐨 Created admin user "kody"`)

	const googleUser = await insertGoogleUser(MOCK_CODE_GOOGLE, {
		email: 'kody@kcd.dev',
		name: 'Kody Dodds',
		given_name: 'Kody',
		family_name: 'Dodds',
	})

	const kody = await prisma.user.create({
		select: { id: true },
		data: {
			email: 'kody@kcd.dev',
			firstName: 'Kody',
			lastName: 'Dodds',
			password: { create: createPassword('kodylovesyou') },
			connections: {
				create: {
					providerName: 'google',
					providerId: googleUser.profile.sub,
				},
			},
			roles: {
				connect: [{ name: 'admin' }, { name: 'user' }, { name: 'organizer' }],
			},
		},
	})

	await prisma.userImage.create({
		data: {
			userId: kody.id,
			objectKey: 'user/kody.png',
		},
	})

	await prisma.group.create({
		data: {
			name: 'Koala Crew',
			description: 'A group for koalas and the people who love them',
			postalCode: '94103',
			country: 'US',
			// Fixed coordinates, so seeding never calls the geocoding API.
			latitude: 37.7726,
			longitude: -122.4099,
			image: {
				create: { objectKey: 'user/kody.png', altText: 'Kody the koala' },
			},
			memberships: {
				create: { userId: kody.id, isOrganizer: true },
			},
		},
	})

	console.timeEnd(`🐨 Created admin user "kody"`)

	console.time(`📍 Created groups to discover`)
	// Groups at different distances from 94103 (San Francisco), for trying
	// the find-a-group flow (#7). Fixed coordinates, so seeding never calls
	// the geocoding API; they match tests/mocks/mapbox.ts.
	const nearbyGroups = [
		{
			name: 'Mission Movers',
			description:
				'A walking group that meets Saturday mornings in Dolores Park.',
			postalCode: '94110',
			latitude: 37.7485,
			longitude: -122.4184,
			members: 3,
		},
		{
			name: 'Peninsula Partners in Parkinson’s',
			description:
				'For people with PD and their care partners. Coffee first, then talk.',
			postalCode: '94002',
			latitude: 37.5161,
			longitude: -122.2916,
			members: 2,
		},
		{
			name: 'Cupertino Care Circle',
			description: null,
			postalCode: '95014',
			latitude: 37.323,
			longitude: -122.0322,
			members: 1,
		},
		{
			name: 'South Hills Walkers',
			description:
				'Walking together in Pittsburgh’s South Hills. All paces welcome.',
			postalCode: '15220',
			latitude: 40.4181,
			longitude: -80.0526,
			members: 3,
		},
		{
			name: 'Toronto PD Walkers',
			description: 'Weekly walks along the waterfront.',
			postalCode: 'M5V 3L9',
			country: 'CA',
			latitude: 43.6426,
			longitude: -79.3871,
			members: 2,
		},
	]
	for (const [index, { members, ...group }] of nearbyGroups.entries()) {
		const memberIds = Array.from(
			{ length: members },
			(_, i) => userIds[(index + i) % userIds.length]!,
		)
		await prisma.group.create({
			data: {
				...group,
				memberships: {
					create: memberIds.map((userId, i) => ({
						userId,
						isOrganizer: i === 0,
					})),
				},
			},
		})
	}

	// A user with a home location and no group, for trying the flow.
	await prisma.user.create({
		data: {
			email: 'nora@example.com',
			firstName: 'Nora',
			lastName: 'Newcomer',
			password: { create: createPassword('noralovesyou') },
			roles: { connect: { name: 'user' } },
			postalCode: '94103',
			country: 'US',
			latitude: 37.7726,
			longitude: -122.4099,
		},
	})
	// A Pittsburgh user with no group, about 3 miles from South Hills Walkers.
	await prisma.user.create({
		data: {
			email: 'joe@example.com',
			firstName: 'Joe',
			lastName: 'Pittsburgh',
			password: { create: createPassword('joelovesyou') },
			roles: { connect: { name: 'user' } },
			postalCode: '15228',
			country: 'US',
			latitude: 40.3696,
			longitude: -80.0439,
		},
	})
	console.timeEnd(`📍 Created groups to discover`)

	console.timeEnd(`🌱 Database has been seeded`)
}

seed()
	.catch((e) => {
		console.error(e)
		process.exit(1)
	})
	.finally(async () => {
		await prisma.$disconnect()
	})

// we're ok to import from the test directory in this file
/*
eslint
	no-restricted-imports: "off",
*/
