import type { Metadata, Viewport } from 'next'
import { Cinzel, Spectral } from 'next/font/google'
import type { ReactNode } from 'react'
import { LocaleSync } from '@/i18n/locale-sync'
import { SoundSync } from '@/lib/sound-sync'
import { StandardPass } from '@/ui/standard-pass'
import '../styles/tokens.css'
import './globals.css'

// Polices du design (docs/DESIGN.md §3) : Cinzel pour les titres, boutons et chiffres
// (capitales lapidaires, chiffres alignés), Spectral pour le texte
const display = Cinzel({ weight: '700', subsets: ['latin'], variable: '--font-display' })
const body = Spectral({
  weight: ['400', '600', '700'],
  style: ['normal', 'italic'],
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
      <body>
        <LocaleSync />
        <SoundSync />
        {children}
        <StandardPass />
      </body>
    </html>
  )
}
