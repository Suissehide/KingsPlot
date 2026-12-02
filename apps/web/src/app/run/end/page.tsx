import type { Metadata } from 'next'
import { RunEndScreen } from '@/screens/run-end'

export const metadata: Metadata = { title: 'Fin de run · KingsPlot' }

export default function RunEndPage() {
  return <RunEndScreen />
}
