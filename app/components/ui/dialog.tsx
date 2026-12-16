import * as React from 'react'
import { cn } from '#app/utils/misc.tsx'
import { Button } from './button.tsx'

/**
 * A modal dialog built on the browser's own <dialog> element. Opened with
 * showModal(), the browser moves focus into it, makes the rest of the page
 * inert, closes it on Escape and returns focus to the opener on close.
 *
 * This adds what <dialog> doesn't do by itself: a title wired up for screen
 * readers, a large Close button, closing on a click outside, and stopping the
 * page behind from scrolling (see `html:has(dialog[open])` in tailwind.css).
 *
 *   <Dialog
 *     title="Koala Crew"
 *     trigger={(open) => <Button onClick={open}>See details</Button>}
 *   >
 *     …content…
 *   </Dialog>
 *
 * Leave out `trigger` and pass `ref` to open it from somewhere else with
 * `ref.current.showModal()`, e.g. from a button inside a <label>, where the
 * dialog itself mustn't go (it would become part of the label).
 */
export function Dialog({
	title,
	trigger,
	children,
	className,
	ref: externalRef,
}: {
	title: React.ReactNode
	/** Renders the control that opens the dialog; call `open` to show it. */
	trigger?: (open: () => void) => React.ReactNode
	children: React.ReactNode
	className?: string
	ref?: React.RefObject<HTMLDialogElement | null>
}) {
	const internalRef = React.useRef<HTMLDialogElement>(null)
	const ref = externalRef ?? internalRef
	const titleId = React.useId()

	return (
		<>
			{trigger?.(() => ref.current?.showModal())}
			<dialog
				ref={ref}
				aria-labelledby={titleId}
				// A click on the dialog element itself, not its content, is a click
				// on the backdrop outside the panel.
				onClick={(event) => {
					if (event.target === event.currentTarget) event.currentTarget.close()
				}}
				className={cn(
					'bg-background text-foreground border-primary m-auto w-[min(40rem,calc(100%-2rem))] max-w-none rounded-3xl border p-0 shadow-xl backdrop:bg-black/60',
					className,
				)}
			>
				{/* The scrolling area is inset from the dialog's edge (margin plus
				    padding still adds up to the panel's p-6 / sm:p-8), so the
				    scrollbar sits inside the rounded border, clear of the corners. */}
				<div className="scrollbar-subtle m-2 my-4 flex max-h-[calc(85vh-2rem)] flex-col overflow-y-auto px-4 py-2 sm:px-6 sm:py-4">
					<h2 id={titleId} className="text-h4 pr-2 break-words">
						{title}
					</h2>
					<div className="mt-4 flex-1">{children}</div>
					<div className="mt-8 flex justify-end">
						<Button
							type="button"
							variant="outline"
							size="lg"
							className="min-h-12 min-w-32"
							onClick={() => ref.current?.close()}
						>
							Close
						</Button>
					</div>
				</div>
			</dialog>
		</>
	)
}
