import { Link } from 'react-router'
import { type Route } from './+types/privacy.ts'

export const meta: Route.MetaFunction = () => [
	{ title: 'Privacy Policy | PD Local' },
	{
		name: 'description',
		content:
			'What PD Local collects, why, who helps us run the site, and your choices.',
	},
]

// DRAFT — NOT LEGAL ADVICE. NEEDS ATTORNEY REVIEW BEFORE LAUNCH.
// Keep this page in step with what the app actually collects: update it in
// the same change that adds a new kind of personal data or a new service
// provider (e.g. addresses, or profile visibility from issue #26).
export default function PrivacyRoute() {
	return (
		<main className="container max-w-3xl py-16">
			<h1 className="text-h2">Privacy Policy</h1>
			<p className="text-body-sm text-muted-foreground mt-2">
				Draft, last updated December 11, 2026
			</p>

			<div className="text-body-md mt-8 space-y-8">
				<p className="bg-muted rounded-lg p-4">
					This is a working draft. PD Local is still being built, and this
					policy will be reviewed by an attorney before we fully launch. It
					describes what the site does today, in plain language.
				</p>

				<section className="space-y-3">
					<h2 className="text-h4">The short version</h2>
					<ul className="list-disc space-y-2 pl-6">
						<li>We collect only what we need to run PD Local.</li>
						<li>We never sell your information, and we don't show ads.</li>
						<li>
							We don't use tracking or advertising cookies, or analytics
							services.
						</li>
						<li>
							You can download your data or delete your account at any time.
						</li>
					</ul>
				</section>

				<section className="space-y-3">
					<h2 className="text-h4">What we collect</h2>
					<p>
						<strong>If you create an account:</strong>
					</p>
					<ul className="list-disc space-y-2 pl-6">
						<li>Your first and last name and your email address.</li>
						<li>
							Your password, stored only in scrambled (hashed) form. We can't
							see it.
						</li>
						<li>A profile photo, if you choose to add one.</li>
						<li>
							If you sign in with Google, your Google account ID, so we can
							recognize you next time. When you sign up with Google, we start
							your profile with the name and photo from your Google account. You
							can change them.
						</li>
						<li>
							If you set up a passkey, its public key. The private part stays on
							your device.
						</li>
						<li>The groups you join.</li>
					</ul>
					<p>
						<strong>If you join the waitlist:</strong> your name and email
						address, so we can tell you when PD Local launches.
					</p>
					<p>
						<strong>When you use the site:</strong> like most websites, our
						server records basic technical information such as your IP address,
						the pages you request and when, for security and to keep the site
						working.
					</p>
					<p>
						We don't ask for health information, and we don't collect your
						address yet. If we add either, we'll update this policy first.
					</p>
				</section>

				<section className="space-y-3">
					<h2 className="text-h4">Who can see your information</h2>
					<p>
						Right now, your name and profile photo appear on your member profile
						page, and members can be found by name in the site's search. Anyone
						who visits PD Local can see these, even without an account. We know
						that being listed on a Parkinson's community site is personal, and
						we're working on limiting who can see profiles. We'll update this
						policy when that changes.
					</p>
					<p>
						Your email address, password and group memberships are not shown to
						other people.
					</p>
				</section>

				<section className="space-y-3">
					<h2 className="text-h4">Cookies</h2>
					<p>We use a few small cookies, only to make the site work:</p>
					<ul className="list-disc space-y-2 pl-6">
						<li>one that keeps you signed in;</li>
						<li>
							short-lived ones while you verify your email or see a message
							after an action;
						</li>
						<li>one that remembers your light or dark appearance choice.</li>
					</ul>
				</section>

				<section className="space-y-3">
					<h2 className="text-h4">Services that help us run PD Local</h2>
					<p>
						We share information with these companies only so they can provide
						their service to us:
					</p>
					<ul className="list-disc space-y-2 pl-6">
						<li>
							<strong>Fly.io</strong> hosts the site and its database.
						</li>
						<li>
							<strong>Tigris</strong> stores profile photos.
						</li>
						<li>
							<strong>Resend</strong> sends our emails, such as sign-up codes,
							and keeps the waitlist mailing list.
						</li>
						<li>
							<strong>Cloudflare Turnstile</strong> checks that sign-up and
							waitlist forms are filled in by a person, not a bot. It sees your
							IP address and basic browser information.
						</li>
						<li>
							<strong>Google</strong>, only if you choose to sign in with it.
							Google tells us your name, email address, and profile photo.
						</li>
					</ul>
				</section>

				<section className="space-y-3">
					<h2 className="text-h4">Your choices</h2>
					<ul className="list-disc space-y-2 pl-6">
						<li>
							<strong>See or change your details</strong> on your profile
							settings page.
						</li>
						<li>
							<strong>Download your data</strong> from your profile settings
							page.
						</li>
						<li>
							<strong>Delete your account</strong> from your profile settings
							page. This removes your account and everything linked to it.
							Copies in our backups are removed as those backups are replaced.
						</li>
						<li>
							<strong>Leave the waitlist</strong> by emailing us, and we'll
							remove you.
						</li>
					</ul>
				</section>

				<section className="space-y-3">
					<h2 className="text-h4">Children</h2>
					<p>
						PD Local is meant for adults. We don't knowingly collect information
						from children under 13.
					</p>
				</section>

				<section className="space-y-3">
					<h2 className="text-h4">Changes and questions</h2>
					<p>
						If we change this policy, we'll update the date at the top, and
						we'll tell members by email about any important change.
					</p>
					<p>
						Questions? Email{' '}
						<a href="mailto:hello@pdlocal.org" className="underline">
							hello@pdlocal.org
						</a>{' '}
						or visit our{' '}
						<Link to="/support" className="underline">
							support page
						</Link>
						.
					</p>
				</section>
			</div>
		</main>
	)
}
