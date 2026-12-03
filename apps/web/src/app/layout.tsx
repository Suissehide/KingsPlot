import type { Metadata, Viewport } from 'next'
import { Alegreya_Sans, Alegreya_SC } from 'next/font/google'
import type { ReactNode } from 'react'
import '../styles/tokens.css'
import './globals.css'

// Polices du design (docs/DESIGN.md §3) : Alegreya SC pour les titres et chiffres, Alegreya Sans pour le texte
const display = Alegreya_SC({ weight: '700', subsets: ['latin'], variable: '--font-display' })
const body = Alegreya_Sans({ weight: ['400', '700'], subsets: ['latin'], variable: '--font-body' })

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
