'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from './TgNewsroom.module.css';
const main = [
  ['/podcast/tg/redazione', 'Redazione'],
  ['/podcast/tg', 'Identità e formato'],
  ['/podcast/tg/presentazione', 'Presentazione'],
] as const;
const lab = [
  ['/podcast/tg/avatar', 'Rifinitura avatar'],
  ['/podcast/tg/performance', 'Prova di recitazione'],
  ['/podcast/tg/espressioni', 'Espressioni e transizioni'],
  ['/podcast/tg/proposte', 'Confronti di recitazione'],
  ['/podcast/tg/presentazione/prove', 'Prove di presentazione'],
] as const;

export function TgNavigation() {
  const pathname = usePathname();
  const laboratory = lab.some(([href]) => href === pathname);
  const links = (items: typeof main | typeof lab) => items.map(([href, label]) =>
    <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}>{label}</Link>);
  return <nav className={styles.navigation} aria-label="Studio TG">
    {links(main)}
    <details key={pathname} className={styles.labNavigation} open={laboratory}>
      <summary>Prove dello studio</summary>
      <div>{links(lab)}</div>
    </details>
  </nav>;
}
