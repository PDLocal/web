import * as E from '@react-email/components'
import { type ReactNode } from 'react'

const LOGO_DATA_URI =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAAACXBIWXMAAAsTAAALEwEAmpwYAAADw0lEQVR4nNWaSUwUQRSG+2ykC1TEDaKJ8aAH9aZnD8ZE0ejFxJtxiULVMEBVO6CgEBcOEkgUXNDoEIW4ICAgGlREEwwqbokzKG4RF0SDMARBB555jcGQ6cZZerqHl7xk0lOv3/9NvamarjeSNI7FKCxBTqeUcFpPBHXLgvYRwSCcLqs5qBtzyoIlx6SmxkuB2hS7fTYR7DgRzBtuweR/zukQEfQCUWxz/RJPuG2dzJnHcuHCZ2Z6o7ktcVzx0ZzZRoitF0x0ZiNKJDPdTz6ixYt/ED4zMUXQOZFYNmSccprKk2aNAsicnrZaFAkYgp0cXSojYrURAbsXK0fCL0UEiIGgZkGhSRIR7JrVQkjQTmslwukro2+8NC8HtpY5wXG1QvUt58/CkryccAC4JaNWnxjFBtvKnPDi8yfQM3wPwXCsISXEmUcy4kYLcnfD/XdvwF9rfvtajSEG5A4ZYNGBbOjo7oZADWMWHsiyFiAuMw2efeyAYO1JxweIy0izDiC3vgZCtey6amsAZmSmQ8/Pfl1hri+f4UjTLTjadBvcnV90x/3o71dn0nSATc4SXVEFjQ0wdVfK6NhpDjsUNjbojt945oT5AMX3GjXF3Glvg2iNZRKvNbW/1IwpunvbfIDq5880xWw+d0Y3Bjc0Lat89th8gJttLk0x60uKdGM2nCrWjLnZ5jIf4MLjh5pi9l+v1Y05eKNOM6a89YH5AHtqqzTFeAYGYPGhfT7j8Vrf4IBmTGbNFfMBlucfAj376ulVfxfNyRIQn6XA9vJS6Orz6I5fln/QfAB03ElDtdYP74POHzKAqLoUMgCvvGgdwKzdHDo9vUGL7+rzqGVmGQC6Un05aABRdSmk3IYAxDrs8Pb7t4DFY0ysw249APrak0dheHg4IADc1IgBuQ0BQC9tafZbvLOl2ZCcxEiAhGzFryczHIN7Q8QBEMFgxZHDMOj16or/5fXCyqICw/IRowHQ8RhFz3DFMjqfZPQN8Xd/2aMWH/EVT1s1nxNIpAGgT89IHXPMgq/xWjhySeE6Vp+316E+F7d3fYX5OZlhES8L1iMRztrCcXN0PPcx4uyH6Dlnrol/uCsLlmy9EBaUywrdIWEfdkI2ODj9rTY4/raYSiYeADs2prGNjTPLRQk/S0ewnkkZKTPHdCqjRPKqCVFKnA5FK3SNZq9Y7ZdFcq+Y0yH878Z/uvW2xEgsJ1mwnijOVkv+2GQHjSWcFeI33WrhZKQinD4174+pHXyFJhHO6nDXM6Obr+bgzIWblMzZztGlUsf+AFZdMD3uhXRCAAAAAElFTkSuQmCC'

export function EmailShell({
	children,
	previewText,
}: {
	children: ReactNode
	previewText?: string
}) {
	return (
		<E.Html lang="en" dir="ltr">
			<E.Head />
			{previewText ? <E.Preview>{previewText}</E.Preview> : null}
			<E.Body style={{ backgroundColor: '#f4f4f5', fontFamily: 'sans-serif' }}>
				<E.Container
					style={{
						backgroundColor: '#ffffff',
						margin: '0 auto',
						padding: '32px 24px',
						maxWidth: '480px',
					}}
				>
					<E.Row style={{ margin: '0 0 24px' }}>
						<E.Column style={{ width: '28px' }}>
							<E.Img
								src={LOGO_DATA_URI}
								width="24"
								height="24"
								alt="PD Local"
								style={{ borderRadius: '6px', display: 'block' }}
							/>
						</E.Column>
						<E.Column>
							<E.Text
								style={{
									fontSize: '14px',
									fontWeight: 700,
									color: '#0f766e',
									margin: 0,
									paddingLeft: '8px',
								}}
							>
								PD Local
							</E.Text>
						</E.Column>
					</E.Row>
					{children}
					<E.Hr style={{ margin: '32px 0', borderColor: '#e4e4e7' }} />
					<E.Text style={{ fontSize: '12px', color: '#71717a', margin: 0 }}>
						PD Local is free to use, always — supported by donations and grants,
						never ads.
					</E.Text>
				</E.Container>
			</E.Body>
		</E.Html>
	)
}

export default function EmailShellPreview() {
	return <EmailShell previewText="Preview">Email content goes here.</EmailShell>
}
