import { Newsletter } from '#app/components/emails/newsletter.tsx'
import {
	FIRST_NAME_VAR,
	resolveSegmentId,
	sendBroadcast,
} from './resend-broadcast.ts'

// Resolve segment before loading anything else so bad/missing args fail fast.
const segmentId = resolveSegmentId(process.argv[2])

// Placeholder content until real newsletter authoring exists — PD Local
// doesn't use Sanity (see docs/steelcitybg-comparison.md), so this just
// proves the send mechanics work end to end. Replace with wherever the real
// content ends up living once that's built.
const newsletter = {
	subject: "What's new at PD Local",
	name: `PD Local newsletter — ${new Date().toISOString().slice(0, 10)}`,
	title: "What's new at PD Local",
	subtitle: 'An occasional update, not a drip campaign',
	body: 'This is placeholder newsletter body text. Real authoring/content tooling comes later — for now this just proves the send mechanics work end to end.',
}

async function main() {
	console.log(`🚀 Sending broadcast to segment ${segmentId}...`)
	const id = await sendBroadcast({
		segmentId,
		from: 'PD Local <info+news@pdlocal.org>',
		subject: newsletter.subject,
		react: Newsletter({
			firstName: FIRST_NAME_VAR,
			title: newsletter.title,
			subtitle: newsletter.subtitle,
			body: newsletter.body,
		}),
		name: newsletter.name,
	})
	console.log(`✅ Broadcast sent! ID: ${id}`)
}

await main()
