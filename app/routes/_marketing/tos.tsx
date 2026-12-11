import { Link } from 'react-router'
import { type Route } from './+types/tos.ts'

export const meta: Route.MetaFunction = () => [
	{ title: 'Terms of Service | PD Local' },
	{
		name: 'description',
		content: 'The ground rules for using PD Local, in plain language.',
	},
]

// DRAFT — NOT LEGAL ADVICE. NEEDS ATTORNEY REVIEW BEFORE LAUNCH.
export default function TermsOfServiceRoute() {
	return (
		<main className="container max-w-3xl py-16">
			<h1 className="text-h2">Terms of Service</h1>
			<p className="text-body-sm text-muted-foreground mt-2">
				Draft, last updated December 11, 2026
			</p>

			<div className="text-body-md mt-8 space-y-8">
				<p className="bg-muted rounded-lg p-4">
					This is a working draft. PD Local is still being built, and these
					terms will be reviewed by an attorney before we fully launch.
				</p>

				<section className="space-y-3">
					<h2 className="text-h4">What PD Local is</h2>
					<p>
						PD Local is a free community for people living with Parkinson's and
						the people who care for them. It will always be free to use, with no
						ads. By creating an account, you agree to these terms and to our{' '}
						<Link to="/privacy" className="underline">
							Privacy Policy
						</Link>
						.
					</p>
				</section>

				<section className="space-y-3">
					<h2 className="text-h4">Not medical advice</h2>
					<p>
						Information on PD Local, including anything other members share, is
						for general information and support only. It isn't medical advice,
						and it isn't a substitute for your doctor or care team. Always talk
						to a qualified professional before changing your treatment. In an
						emergency, call your local emergency number.
					</p>
				</section>

				<section className="space-y-3">
					<h2 className="text-h4">Your account</h2>
					<ul className="list-disc space-y-2 pl-6">
						<li>Use your real name and an email address you can access.</li>
						<li>
							Keep your sign-in details to yourself, and tell us if you think
							someone else is using your account.
						</li>
						<li>
							You can delete your account at any time from your profile
							settings.
						</li>
					</ul>
				</section>

				<section className="space-y-3">
					<h2 className="text-h4">Being a good neighbor</h2>
					<p>
						PD Local works because people treat each other with care. Please:
					</p>
					<ul className="list-disc space-y-2 pl-6">
						<li>be kind and respectful, even when you disagree;</li>
						<li>
							keep other people's private information private, including their
							health details, unless they've said you may share it;
						</li>
						<li>don't pretend to be someone else;</li>
						<li>
							don't post anything illegal, hateful, harassing or misleading;
						</li>
						<li>
							don't advertise, sell, or promote products, treatments or
							services;
						</li>
						<li>
							don't try to break, overload or misuse the site, or collect
							information about other members.
						</li>
					</ul>
					<p>
						We may remove content or suspend or close accounts that break these
						rules, to keep the community safe.
					</p>
				</section>

				<section className="space-y-3">
					<h2 className="text-h4">What you share</h2>
					<p>
						You own what you post. You give PD Local permission to show it on
						the site so the community can see it, and you can remove it at any
						time.
					</p>
				</section>

				<section className="space-y-3">
					<h2 className="text-h4">The service</h2>
					<p>
						We work hard to keep PD Local running and useful, but it's provided
						as it is, and we can't promise it will always be available or free
						of mistakes. We may change or add features as the site grows.
					</p>
				</section>

				<section className="space-y-3">
					<h2 className="text-h4">Changes and questions</h2>
					<p>
						If we change these terms, we'll update the date at the top, and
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
