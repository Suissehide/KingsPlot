import type { Metadata } from 'next'
import { ChooseKingdomScreen } from '@/screens/choose-kingdom'

export const metadata: Metadata = { title: 'Nouvelle run · KingsPlot' }

export default function NewRunPage() {
  return <ChooseKingdomScreen />
}
