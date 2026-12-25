import { ReviewForm } from "@/components/reviews/review-form";
import { ReviewList } from "@/components/reviews/review-list";
import { listReviews } from "@/lib/reviews/list";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Avis",
  description: "Le livre d'or de Rusty James News : lisez les avis des lecteurs et laissez le vôtre.",
  alternates: { canonical: "/avis" },
};

export default function ReviewsPage() {
  return (
    <main className="avis">
      <header className="avis-hero">
        <nav className="avis-crumb" aria-label="Fil d’Ariane">
          <Link href="/">Accueil</Link> / <b aria-current="page">Avis</b>
        </nav>
        <p className="avis-kicker">Livre d&apos;or</p>
        <h1>Avis</h1>
        <p className="avis-lede">
          Une question, un témoignage ou un message d&apos;encouragement ? Écrivez-nous dans le livre d&apos;or, je vous
          répondrai avec plaisir !
        </p>
      </header>
      <div className="avis-in">
        <section className="avis-write" aria-labelledby="avis-write">
          <h2 id="avis-write">Écrire dans le livre d&apos;or</h2>
          <p>Votre message est publié tout de suite, sans validation.</p>
          <ReviewForm />
        </section>
        <Suspense fallback={<p className="avis-empty">Chargement des avis…</p>}>
          <Reviews />
        </Suspense>
      </div>
    </main>
  );
}

async function Reviews() {
  const { reviews, total } = await listReviews();
  return (
    <section className={total === 0 ? "avis-all is-empty" : "avis-all"}>
      <h2>{total === 0 ? "Aucun avis" : `${total.toLocaleString("fr-FR")} avis`}</h2>
      {total === 0 ? <p className="avis-empty">Soyez le premier à écrire dans le livre d&apos;or.</p> : <ReviewList reviews={reviews} />}
    </section>
  );
}
