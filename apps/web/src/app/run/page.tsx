import type { Metadata } from 'next'
import { RunScreen } from '@/screens/run'

export const metadata: Metadata = { title: 'Run · KingsPlot' }

export default function RunPage() {
  return <RunScreen />
}
