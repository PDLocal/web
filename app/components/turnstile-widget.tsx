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
		}
	}
}

// Explicit (not auto-render) Turnstile: auto-render scans the DOM once on
// script load and injects the widget + its hidden input directly into a div
// React also manages, which can race hydration (React discards DOM it didn't
// render itself, taking the just-injected widget with it — this caused every
// submit to fail with a missing token). Rendering explicitly into a ref'd div
// that React never touches the children of sidesteps that.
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
		function render() {
			if (!containerRef.current || !window.turnstile || widgetIdRef.current)
				return
			widgetIdRef.current = window.turnstile.render(containerRef.current, {
				sitekey: siteKey,
				// Stay invisible for the common case (the non-interactive check
				// passes silently); only show the widget if Cloudflare decides an
				// actual interactive challenge is needed.
				appearance: 'interaction-only',
			})
		}

		if (window.turnstile) {
			render()
			return
		}
		const script = document.querySelector<HTMLScriptElement>(
			'script[src^="https://challenges.cloudflare.com/turnstile"]',
		)
		script?.addEventListener('load', render)
		return () => script?.removeEventListener('load', render)
	}, [siteKey])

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

	return (
		<>
			<div ref={containerRef} />
			<script
				defer
				src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
				nonce={nonce}
			/>
		</>
	)
}
