import { DocHeading, DocLink } from './legal-doc.tsx'

// DRAFT — NOT LEGAL ADVICE. NEEDS ATTORNEY REVIEW BEFORE LAUNCH.

/**
 * The Terms of Service text, shared by the /tos page and the dialog on the
 * signup form, so there is one source of truth. The page or dialog supplies
 * the title.
 */
export function TermsOfServiceContent() {
	return (
		<>
			<p className="text-body-sm text-muted-foreground mt-2">
				Draft, last updated December 11, 2026
			</p>

			<div className="text-body-md mt-8 space-y-8">
				<p className="bg-muted rounded-lg p-4">
					This is a working draft. PD Local is still being built, and these
					terms will be reviewed by an attorney before we fully launch.
				</p>

				<section className="space-y-3">
					<DocHeading>What PD Local is</DocHeading>
					<p>
						PD Local is a free community for people living with Parkinson's and
						the people who care for them. It will always be free to use, with no
						ads. By creating an account, you agree to these terms and to our{' '}
						<DocLink to="/privacy">Privacy Policy</DocLink>.
					</p>
				</section>

				<section className="space-y-3">
					<DocHeading>Not medical advice</DocHeading>
					<p>
						Information on PD Local, including anything other members share, is
						for general information and support only. It isn't medical advice,
						and it isn't a substitute for your doctor or care team. Always talk
						to a qualified professional before changing your treatment. In an
						emergency, call your local emergency number.
					</p>
				</section>

				<section className="space-y-3">
					<DocHeading>Your account</DocHeading>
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
					<DocHeading>Being a good neighbor</DocHeading>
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
					<DocHeading>What you share</DocHeading>
					<p>
						You own what you post. You give PD Local permission to show it on
						the site so the community can see it, and you can remove it at any
						time.
					</p>
				</section>

				<section className="space-y-3">
					<DocHeading>The service</DocHeading>
					<p>
						We work hard to keep PD Local running and useful, but it's provided
						as it is, and we can't promise it will always be available or free
						of mistakes. We may change or add features as the site grows.
					</p>
				</section>

				<section className="space-y-3">
					<DocHeading>Changes and questions</DocHeading>
					<p>
						If we change these terms, we'll update the date at the top, and
						we'll tell members by email about any important change.
					</p>
					<p>
						Questions? Email{' '}
						<a href="mailto:hello@pdlocal.org" className="underline">
							hello@pdlocal.org
						</a>{' '}
						or visit our <DocLink to="/support">support page</DocLink>.
					</p>
				</section>
			</div>
		</>
	)
}
