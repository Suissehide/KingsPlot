import type { Metadata, Viewport } from 'next'
import { Spectral, Spectral_SC } from 'next/font/google'
import type { ReactNode } from 'react'
import '../styles/tokens.css'
import './globals.css'

// Polices du design (docs/DESIGN.md §3) : Spectral SC pour les titres, boutons et chiffres
// (petites capitales gravées, chiffres alignés bien distincts), Spectral pour le texte
const display = Spectral_SC({ weight: '700', subsets: ['latin'], variable: '--font-display' })
const body = Spectral({
  weight: ['400', '600', '700'],
  subsets: ['latin'],
  variable: '--font-body',
})

export const metadata: Metadata = {
  title: 'KingsPlot',
  description: 'Construis ton petit royaume sur une grille de 9×6, puis regarde-le se battre.',
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#4e6b2e',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" className={`${display.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  )
}
