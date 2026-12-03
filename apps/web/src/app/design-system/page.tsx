import type { Metadata } from 'next'
import { Showcase } from './showcase'

export const metadata: Metadata = { title: "Composants d'interface · KingsPlot" }

export default function DesignSystemPage() {
  return <Showcase />
}
