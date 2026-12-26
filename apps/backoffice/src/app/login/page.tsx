import { LoginForm } from "./login-form";
import { LoginHero } from "@/components/login-hero";
import { Logo } from "@/components/logo";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { expired } = await searchParams;
  return (
    <main className="login">
      <div className="login-shell">
        <section className="login-hero">
          <div className="login-brand">
            <Logo size={38} />
            <span>Mchango</span>
          </div>
          <LoginHero />
          <h1>Chaque cotisation, vérifiable.</h1>
          <p>Les membres se paient entre eux ; Mchango garde la preuve.</p>
          <ul className="hero-points">
            <li>Aucun argent ne transite par Mchango</li>
            <li>Confirmé par le bénéficiaire</li>
            <li>Journal scellé</li>
          </ul>
        </section>

        <section className="login-panel">
          <div className="login-mobile-brand">
            <Logo size={34} />
            <span>Mchango</span>
          </div>
          <div className="login-tags">
            <span className="eyebrow">Back-office · équipe</span>
            <span className="secure-pill">
              <span aria-hidden="true" className="secure-dot" /> Connexion sécurisée
            </span>
          </div>
          <h2>Bon retour</h2>
          <p className="muted login-lead">Identifiez-vous pour accéder à l&apos;administration. Trois éléments sont demandés, c&apos;est voulu.</p>
          {expired && (
            <p className="notice" role="status">
              Votre session a expiré. Reconnectez-vous.
            </p>
          )}
          <LoginForm />
          <p className="login-foot">
            Mot de passe ou téléphone perdu ? Demandez de nouveaux identifiants à un super administrateur. Toute action est
            inscrite au journal d&apos;audit.
          </p>
        </section>
      </div>
      <p className="login-legal">Mchango ne détient, ne transfère et ne garantit aucun fonds.</p>
    </main>
  );
}
