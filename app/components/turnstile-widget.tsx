import { useEffect, useRef } from 'react'
import { useNonce } from '#app/utils/nonce-provider.ts'

declare global {
	interface Window {
		turnstile?: {
			render: (
				container: HTMLElement,
				options: {
					sitekey: string
					appearance?: 'always' | 'execute' | 'interaction-only'
				},
			) => string
			reset: (widgetId: string) => void
			remove: (widgetId: string) => void
		}
	}
}

const SCRIPT_SRC =
	'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

let scriptPromise: Promise<void> | null = null

function loadTurnstileScript(nonce: string) {
	if (window.turnstile) return Promise.resolve()
	scriptPromise ??= new Promise<void>((resolve, reject) => {
		const script = document.createElement('script')
		script.src = SCRIPT_SRC
		script.async = true
		if (nonce) script.nonce = nonce
		script.addEventListener('load', () => resolve())
		script.addEventListener('error', () => {
			scriptPromise = null
			reject(new Error('Failed to load Cloudflare Turnstile'))
		})
		document.head.appendChild(script)
	}).catch((error: unknown) => {
		console.error(error)
	})
	return scriptPromise
}

// Explicit (not auto-render) Turnstile: auto-render scans the DOM once on
// script load and injects the widget + its hidden input directly into a div
// React also manages, which can race hydration (React discards DOM it didn't
// render itself, taking the just-injected widget with it — this caused every
// submit to fail with a missing token). Rendering explicitly into a ref'd div
// that React never touches the children of sidesteps that.
//
// The script is injected from an effect rather than rendered as a <script>
// tag: React never executes a <script> it adds during client-side
// navigation, so arriving at /signup from the "Create an account" link on
// /login left window.turnstile undefined and every submit failed with
// "Turnstile: missing token". A full page load happened to work.
//
// `resetSignal`: Turnstile tokens are single-use, so after any submission
// attempt resolves (success or failure) the consumed token can't be reused.
// Pass something that changes identity on every action response (e.g.
// `actionData`) and the widget resets itself so a retry gets a fresh token.
export function TurnstileWidget({
	siteKey,
	resetSignal,
}: {
	siteKey: string
	resetSignal?: unknown
}) {
	const nonce = useNonce()
	const containerRef = useRef<HTMLDivElement>(null)
	const widgetIdRef = useRef<string | null>(null)

	useEffect(() => {
		let cancelled = false
		void loadTurnstileScript(nonce).then(() => {
			if (cancelled || !containerRef.current || !window.turnstile) return
			if (widgetIdRef.current) return
			widgetIdRef.current = window.turnstile.render(containerRef.current, {
				sitekey: siteKey,
				// Stay invisible for the common case (the non-interactive check
				// passes silently); only show the widget if Cloudflare decides an
				// actual interactive challenge is needed.
				appearance: 'interaction-only',
			})
		})
		return () => {
			cancelled = true
			if (widgetIdRef.current && window.turnstile) {
				window.turnstile.remove(widgetIdRef.current)
			}
			widgetIdRef.current = null
		}
	}, [siteKey, nonce])

	const isFirstRender = useRef(true)
	useEffect(() => {
		if (isFirstRender.current) {
			isFirstRender.current = false
			return
		}
		if (widgetIdRef.current && window.turnstile) {
			window.turnstile.reset(widgetIdRef.current)
		}
	}, [resetSignal])

	return <div ref={containerRef} />
}
