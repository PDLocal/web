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
