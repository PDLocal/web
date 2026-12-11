import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { faker } from '@faker-js/faker'
import fsExtra from 'fs-extra'
import { HttpResponse, passthrough, http, type HttpHandler } from 'msw'

const { json } = HttpResponse

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const here = (...s: Array<string>) => path.join(__dirname, ...s)

const googleUserFixturePath = path.join(
	here(
		'..',
		'fixtures',
		'google',
		`users.${process.env.VITEST_POOL_ID || 0}.local.json`,
	),
)

// The mock profile photo is the app's own default avatar, so the browser can
// load it on the onboarding page (MSW only intercepts server-side requests).
// The server-side download is served by the handler below, so it works even if
// the dev server ended up on a different port.
export const MOCK_GOOGLE_PICTURE_URL = `http://localhost:${process.env.PORT || 3000}/img/user.png`

await fsExtra.ensureDir(path.dirname(googleUserFixturePath))

function createGoogleUser(code?: string | null) {
	const firstName = faker.person.firstName()
	const lastName = faker.person.lastName()
	code ??= faker.string.uuid()
	return {
		code,
		accessToken: `${code}_mock_access_token`,
		// the shape of Google's OpenID Connect userinfo response
		profile: {
			sub: faker.string.numeric(21),
			email: faker.internet.email({ firstName, lastName }),
			email_verified: true,
			name: `${firstName} ${lastName}`,
			given_name: firstName,
			family_name: lastName,
			picture: MOCK_GOOGLE_PICTURE_URL,
		},
	}
}

export type GoogleUser = ReturnType<typeof createGoogleUser>

async function getGoogleUsers() {
	try {
		if (await fsExtra.pathExists(googleUserFixturePath)) {
			const json = await fsExtra.readJson(googleUserFixturePath)
			return json as Array<GoogleUser>
		}
		return []
	} catch (error) {
		console.error(error)
		return []
	}
}

export async function deleteGoogleUser(email: string) {
	const users = await getGoogleUsers()
	const user = users.find((u) => u.profile.email === email)
	if (!user) return null
	await setGoogleUsers(users.filter((u) => u.profile.email !== email))
	return user
}

export async function deleteGoogleUsers() {
	await fsExtra.remove(googleUserFixturePath)
}

async function setGoogleUsers(users: Array<GoogleUser>) {
	await fsExtra.writeJson(googleUserFixturePath, users, { spaces: 2 })
}

export async function insertGoogleUser(
	code?: string | null,
	overrides: Partial<GoogleUser['profile']> = {},
) {
	const googleUsers = await getGoogleUsers()
	let user = googleUsers.find((u) => u.code === code)
	const newUser = createGoogleUser(code)
	Object.assign(newUser.profile, overrides)
	if (user) {
		Object.assign(user, newUser)
	} else {
		user = newUser
		googleUsers.push(user)
	}
	await setGoogleUsers(googleUsers)
	return user
}

const passthroughGoogle =
	!process.env.GOOGLE_CLIENT_ID?.startsWith('MOCK_') &&
	process.env.NODE_ENV !== 'test'

export const handlers: Array<HttpHandler> = [
	http.post('https://oauth2.googleapis.com/token', async ({ request }) => {
		if (passthroughGoogle) return passthrough()
		const params = new URLSearchParams(await request.text())

		const code = params.get('code')
		const googleUsers = await getGoogleUsers()
		let user = googleUsers.find((u) => u.code === code)
		if (!user) {
			user = await insertGoogleUser(code)
		}

		return json({
			access_token: user.accessToken,
			token_type: 'Bearer',
			expires_in: 3599,
			scope: 'openid email profile',
		})
	}),
	http.get(
		'https://openidconnect.googleapis.com/v1/userinfo',
		async ({ request }) => {
			if (passthroughGoogle) return passthrough()

			const accessToken = request.headers
				.get('authorization')
				?.slice('Bearer '.length)
			if (!accessToken) return new Response('Unauthorized', { status: 401 })

			const user = (await getGoogleUsers()).find(
				(u) => u.accessToken === accessToken,
			)
			if (!user) return new Response('Not Found', { status: 404 })

			return json(user.profile)
		},
	),
	http.get(MOCK_GOOGLE_PICTURE_URL, async () => {
		if (passthroughGoogle) return passthrough()

		const buffer = await fsExtra.readFile('./public/img/user.png')
		return new Response(buffer, { headers: { 'content-type': 'image/png' } })
	}),
]
