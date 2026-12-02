import type { Metadata } from 'next'
import { Suspense } from 'react'
import { KingdomScreen } from '@/screens/kingdom'

export const metadata: Metadata = { title: 'Royaume · KingsPlot' }

export default function KingdomPage() {
  return (
    <Suspense>
      <KingdomScreen />
    </Suspense>
  )
}
