import type { Metadata } from 'next'
import { Sandbox } from '@/game/sandbox'

export const metadata: Metadata = {
  title: 'Bac à sable de combat · KingsPlot',
}

export default function SandboxPage() {
  return <Sandbox />
}
