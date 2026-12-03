import type { Metadata } from 'next'
import { OptionsScreen } from '@/screens/options'

export const metadata: Metadata = { title: 'Options · KingsPlot' }

export default function OptionsPage() {
  return <OptionsScreen />
}
