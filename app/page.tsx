import Link from 'next/link';
import { Suspense } from 'react';
import { AuthButton } from '@/components/auth-button';
import { hasEnvVars } from '@/lib/utils';
import { EnvVarWarning } from '@/components/env-var-warning';
import InteractiveDemo from '@/components/landing/interactive-demo';
import { Swords, Users, Trophy, BarChart3, Zap, GraduationCap } from 'lucide-react';

export default function Home() {
  return (
    <main className="min-h-screen flex flex-col">
      {/* Nav */}
      <nav className="w-full flex justify-center h-16 shrink-0">
        <div className="w-full max-w-5xl flex justify-between items-center px-5">
          <Link href="/" className="text-lg font-bold tracking-tight text-white/90">
            Yinsh
          </Link>
          {!hasEnvVars ? (
            <EnvVarWarning />
          ) : (
            <Suspense>
              <AuthButton />
            </Suspense>
          )}
        </div>
      </nav>

      {/* Hero */}
      <section className="flex-1 flex flex-col items-center justify-center px-5 py-12 md:py-20">
        <div className="max-w-2xl text-center mb-12">
          <h1 className="text-4xl md:text-6xl font-bold tracking-tight text-white/95 mb-4">
            Yinsh Online
          </h1>
          <p className="text-lg md:text-xl text-white/60 max-w-md mx-auto">
            The abstract strategy game. Play friends, climb the ladder, prove you're the best.
          </p>
          <div className="flex gap-3 justify-center mt-8">
            <Link
              href="/auth/sign-up"
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-card text-card-foreground font-semibold text-sm hover:bg-card/90 transition-colors shadow-lg"
            >
              <Swords className="h-4 w-4" /> Play Now
            </Link>
            <Link
              href="/auth/login"
              className="inline-flex items-center px-6 py-2.5 rounded-full text-white/70 font-medium text-sm hover:text-white/90 transition-colors"
            >
              Sign In
            </Link>
          </div>
        </div>
      </section>

      {/* Interactive Demo */}
      <section className="w-full max-w-2xl mx-auto px-5 py-12">
        <h2 className="text-2xl font-bold tracking-tight text-white/90 text-center mb-2">
          Learn in 30 Seconds
        </h2>
        <p className="text-sm text-white/50 text-center mb-8">
          Try it — tap the board below.
        </p>
        <InteractiveDemo />
      </section>

      {/* Features */}
      <section className="w-full max-w-4xl mx-auto px-5 py-16">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-6">
          <FeatureCard
            icon={<Swords className="h-5 w-5" />}
            title="Play Friends"
            description="Invite friends and play in real time with live board updates."
          />
          <FeatureCard
            icon={<Trophy className="h-5 w-5" />}
            title="Elo Ratings"
            description="Track your skill with an Elo rating that updates after every game."
          />
          <FeatureCard
            icon={<Users className="h-5 w-5" />}
            title="Friends & Profiles"
            description="Add friends, view profiles, and check game history."
          />
          <FeatureCard
            icon={<BarChart3 className="h-5 w-5" />}
            title="Leaderboards"
            description="Weekly friend leaderboards to see who's climbing fastest."
          />
          <FeatureCard
            icon={<Zap className="h-5 w-5" />}
            title="Instant Games"
            description="Create a game and your opponent gets notified immediately."
          />
          <FeatureCard
            icon={<GraduationCap className="h-5 w-5" />}
            title="Tutorial"
            description="Step-by-step guide to learn Yinsh from scratch."
          />
        </div>
      </section>

      {/* Footer CTA */}
      <section className="w-full max-w-2xl mx-auto px-5 py-16 text-center">
        <p className="text-white/50 text-sm mb-4">Ready?</p>
        <Link
          href="/auth/sign-up"
          className="inline-flex items-center gap-2 px-8 py-3 rounded-full bg-card text-card-foreground font-semibold hover:bg-card/90 transition-colors shadow-lg"
        >
          <Swords className="h-4 w-4" /> Create Account
        </Link>
      </section>

      <footer className="w-full flex items-center justify-center py-8">
        <span className="text-xs text-white/30">Yinsh Online</span>
      </footer>
    </main>
  );
}

function FeatureCard({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="rounded-2xl bg-card p-5 border border-border shadow-lg">
      <div className="text-card-foreground/70 mb-3">{icon}</div>
      <h3 className="text-sm font-bold text-card-foreground mb-1">{title}</h3>
      <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
    </div>
  );
}
