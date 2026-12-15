import type { ReactElement } from 'react';
import styles from './Banner.module.css';

interface BannerProps {
  eyebrow: string;
  title: string;
  description: string;
}

/** Cabecera contextual de vista con jerarquía clínica clara. */
export function Banner({ eyebrow, title, description }: BannerProps): ReactElement {
  return (
    <section className={styles.banner} aria-labelledby="page-banner-title">
      <div className={styles.content}>
        <p className={styles.eyebrow}>{eyebrow}</p>
        <h1 id="page-banner-title" className={styles.title}>
          {title}
        </h1>
        <p className={styles.lead}>{description}</p>
      </div>
    </section>
  );
}