import Link from 'next/link'
import styles from './home.module.css'

export default function HomePage() {
  return (
    <main className={styles.home}>
      <h1 className={styles.title}>KingsPlot</h1>
      <p className={styles.pitch}>
        Construis un petit royaume médiéval sur une grille de 9×6, puis regarde-le se battre tout
        seul.
      </p>
      <nav className={styles.links}>
        <Link href="/sandbox">Bac à sable de combat</Link>
        <Link href="/design-system">Composants d'interface</Link>
      </nav>
    </main>
  )
}
