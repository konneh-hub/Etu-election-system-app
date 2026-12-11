"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { SignOutButton } from "@/app/components/auth-actions";

const navItems = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About UEMS" },
  { href: "/elections", label: "Elections" },
  { href: "/results", label: "Results" },
  { href: "/help", label: "Help" },
];

export function PublicHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();
  return (
    <header className="site-header">
      <div className="header-inner">
        <Link className="brand-lockup" href="/" aria-label="UEMS home" onClick={() => setMenuOpen(false)}>
          <Image className="brand-logo" src="/etu.jpg" alt="Eastern Technical University of Sierra Leone crest" width={48} height={48} priority />
          <span><span className="brand-title">UEMS</span><span className="brand-subtitle" style={{display:"block"}}>ETU-SL · UNIVERSITY ELECTIONS</span></span>
        </Link>
        <button className="menu-toggle" type="button" aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? "✕" : "☰"}</button>
        <nav className={`site-nav${menuOpen ? " site-nav-open" : ""}`} aria-label="Main navigation">
          {navItems.map(item => <Link key={item.href} href={item.href} aria-current={pathname === item.href ? "page" : undefined} onClick={() => setMenuOpen(false)}>{item.label}</Link>)}
        </nav>
        <div className="header-actions"><Link className="button button-light" href="/sign-in">Sign in <span aria-hidden="true">→</span></Link></div>
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <div className="footer-brand"><Image className="brand-logo" src="/etu.jpg" alt="" width={44} height={44}/><div><strong>University Election Management System</strong><div style={{fontSize:".82rem",color:"#d7dced"}}>Eastern Technical University of Sierra Leone</div></div></div>
            <p>Supporting university elections with clear procedures, accessible information, privacy and accountability.</p>
          </div>
          <div><h3>Explore</h3><div className="footer-links"><Link href="/about">About UEMS</Link><Link href="/elections">Election information</Link><Link href="/results">Published results</Link></div></div>
          <div><h3>Support and access</h3><div className="footer-links"><Link href="/help">Help and contact</Link><Link href="/sign-in">Authorized user sign in</Link><Link href="/help">Contact guidance</Link></div></div>
        </div>
        <div className="footer-bottom"><span>Education · Entrepreneurship · Technology</span><span>UEMS · Public information portal</span></div>
      </div>
    </footer>
  );
}


/** Minimal navigation required for the voter home: university crest/brand and Help only. */
export function VoterLayout({ children }: { children: React.ReactNode }) {
  return <>
    <header className="voter-header">
      <div className="voter-header-inner">
        <Link className="brand-lockup" href="/" aria-label="UEMS home">
          <Image className="brand-logo" src="/etu.jpg" alt="Eastern Technical University of Sierra Leone crest" width={44} height={44} priority />
          <span><span className="brand-title">UEMS</span><span className="brand-subtitle" style={{display:"block"}}>ETU-SL · UNIVERSITY ELECTIONS</span></span>
        </Link>
        <Link className="voter-help-link" href="/help">Help</Link>
      </div>
    </header>
    <main className="voter-main">{children}</main>
    <footer className="voter-footer"><span>UEMS · Eastern Technical University of Sierra Leone</span><SignOutButton /></footer>
  </>;
}

export function PublicLayout({ children }: { children: React.ReactNode }) {
  return <><PublicHeader/><main className="site-main">{children}</main><PublicFooter/></>;
}

export function PageIntro({ title, description }: { title: string; description: string }) {
  return <section className="page-hero"><div className="container"><div className="breadcrumb"><Link href="/">Home</Link> / {title}</div><h1>{title}</h1><p className="lead">{description}</p></div></section>;
}
