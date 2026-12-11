import Image from "next/image";
import Link from "next/link";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className={`brand${compact ? " brand-compact" : ""}`}>
      <Image
        src="/images/images.jpg"
        alt="Eastern Technical University of Sierra Leone crest"
        width={48}
        height={56}
        priority
        className="brand-crest"
      />
      <span className="brand-copy">
        <strong>ETU Elections</strong>
        <span>Eastern Technical University</span>
      </span>
    </Link>
  );
}

export function PublicHeader() {
  return (
    <>
      <div className="topline">
        <div className="site-container topline-inner">
          <span>Eastern Technical University of Sierra Leone</span>
          <span>Education · Entrepreneurship · Technology</span>
        </div>
      </div>
      <header className="site-header">
        <div className="site-container nav-inner">
          <Brand />
          <nav className="main-nav" aria-label="Main navigation">
            <Link href="/elections">Elections</Link>
            <Link href="/results">Results</Link>
            <Link href="/about">About</Link>
          </nav>
          <div className="nav-actions">
            <Link className="nav-login" href="/login">Sign in</Link>
            <Link className="button button-small button-gold" href="/register">Create account</Link>
          </div>
        </div>
      </header>
    </>
  );
}

export function PublicFooter() {
  return (
    <footer className="site-footer">
      <div className="site-container footer-inner">
        <div>
          <Brand compact />
          <p>Clear processes. Trusted participation. A stronger ETU community.</p>
        </div>
        <div className="footer-links">
          <Link href="/elections">Public elections</Link>
          <Link href="/results">Published results</Link>
          <Link href="/about">How UEMS works</Link>
          <Link href="/login">Account sign in</Link>
        </div>
        <div className="footer-bottom">
          <span>© Eastern Technical University of Sierra Leone</span>
          <span>University Election Management System</span>
        </div>
      </div>
    </footer>
  );
}

export function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PublicHeader />
      <main>{children}</main>
      <PublicFooter />
    </>
  );
}

export function AuthShell({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <main className="auth-page">
      <div className="auth-orbit auth-orbit-one" />
      <div className="auth-orbit auth-orbit-two" />
      <div className="auth-topbar">
        <Brand />
        <Link href="/" className="auth-back-link">Back to home</Link>
      </div>
      <div className="auth-layout">
        <section className="auth-intro">
          <span className="eyebrow eyebrow-light">{eyebrow}</span>
          <h1>{title}</h1>
          <p>{description}</p>
          <div className="auth-promise">
            <span className="promise-icon" aria-hidden="true">✓</span>
            <span>Secure access, verified participation, and a transparent election process.</span>
          </div>
        </section>
        <section className="auth-card" aria-label={title}>
          {children}
        </section>
      </div>
      <div className="auth-bottom">ETU University Election Management System</div>
    </main>
  );
}
