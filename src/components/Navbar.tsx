import { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeftRight,
  BarChart3,
  Heart,
  Home,
  Menu,
  Shield,
  Sparkles,
  X,
} from 'lucide-react';
import type { Language, TabId } from '../types/portal';
import { TRANSLATIONS } from '../data/translations';
import { BrandLogo } from './BrandLogo';

interface NavbarProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  lang: Language;
  onChangeLang: (lang: Language) => void;
  followedCount: number;
  onOpenStudio: () => void;
}

export function Navbar({
  activeTab,
  onSelectTab,
  lang,
  onChangeLang,
  followedCount,
  onOpenStudio,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const t = TRANSLATIONS[lang];

  const navItems: { id: TabId; label: string; icon: typeof Home }[] = [
    { id: 'home', label: t.nav.home, icon: Home },
    { id: 'transfers', label: t.nav.transfers, icon: ArrowLeftRight },
    { id: 'clubs', label: t.nav.clubs, icon: Shield },
    { id: 'stats', label: t.nav.stats, icon: BarChart3 },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-[#07090E]/85 backdrop-blur-xl border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-13 md:h-16 flex items-center justify-between gap-4 lg:gap-8">
          {/* Left: Brand Logo */}
          <button
            type="button"
            onClick={() => onSelectTab('home')}
            className="flex items-center cursor-pointer rounded-md focus-visible:outline-[#C6FF00]"
            aria-label="PitchPulse Home"
          >
            <span className="md:hidden">
              <BrandLogo compact />
            </span>
            <span className="hidden md:inline-flex">
              <BrandLogo />
            </span>
          </button>

          {/* Center: Desktop 4 Main Navigation Tabs with smooth animated indicator */}
          <nav
            aria-label="Main navigation"
            className="hidden md:flex items-center gap-1 lg:gap-2"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative px-3.5 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 rounded-lg cursor-pointer ${
                    isActive
                      ? 'text-[#C6FF00]'
                      : 'text-slate-300 hover:text-white hover:bg-white/[0.04]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="desktop-nav-bg"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-lg bg-white/[0.07] -z-10"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                  {isActive && (
                    <motion.span
                      layoutId="desktop-nav-underline"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute left-3.5 right-3.5 -bottom-[13px] h-[2px] bg-[#C6FF00] shadow-[0_0_10px_rgba(198,255,0,0.85)]"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Desktop Actions */}
          <div className="hidden md:flex items-center gap-2.5 lg:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onSelectTab('clubs')}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-slate-200 bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Heart className="w-3.5 h-3.5 text-[#C6FF00]" aria-hidden="true" />
              <span>{t.nav.myClubs}</span>
              <span
                data-testid="followed-clubs-count"
                className="font-mono-num text-[11px] font-bold px-1.5 py-0.5 rounded bg-[#C6FF00]/15 text-[#C6FF00]"
              >
                {followedCount}
              </span>
            </button>

            {/* Language Switcher PL | EN */}
            <div
              role="group"
              aria-label={t.nav.languageLabel}
              className="inline-flex items-center p-0.5 rounded-lg bg-[#111520] border border-white/10 shrink-0"
            >
              <button
                type="button"
                onClick={() => onChangeLang('pl')}
                aria-pressed={lang === 'pl'}
                className={`px-2.5 py-1.5 rounded-md font-mono-num text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  lang === 'pl'
                    ? 'bg-[#C6FF00] text-[#07090E]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                PL
              </button>
              <button
                type="button"
                onClick={() => onChangeLang('en')}
                aria-pressed={lang === 'en'}
                className={`px-2.5 py-1.5 rounded-md font-mono-num text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  lang === 'en'
                    ? 'bg-[#C6FF00] text-[#07090E]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                EN
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenStudio}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold text-[#07090E] bg-[#C6FF00] hover:bg-[#d6ff3d] transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-[0_0_20px_-6px_rgba(198,255,0,0.65)]"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.nav.studio}</span>
            </button>
          </div>

          {/* Mobile Right Controls */}
          <div className="flex md:hidden items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenStudio}
              className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg text-xs font-bold text-[#07090E] bg-[#C6FF00] whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.nav.studio}</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? t.nav.closeMenu : t.nav.menu}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-white/[0.06] border border-white/10 text-slate-200 cursor-pointer"
            >
              {mobileMenuOpen ? (
                <X className="w-5 h-5" />
              ) : (
                <Menu className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Settings Panel (Language Switcher & My Clubs shortcut) */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-white/10 bg-[#0D111C] px-4 py-4 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <span className="text-xs font-semibold text-slate-300">
                {t.nav.languageLabel}
              </span>
              <div
                role="group"
                aria-label={t.nav.languageLabel}
                className="inline-flex items-center p-0.5 rounded-lg bg-[#07090E] border border-white/10"
              >
                <button
                  type="button"
                  onClick={() => {
                    onChangeLang('pl');
                    setMobileMenuOpen(false);
                  }}
                  aria-pressed={lang === 'pl'}
                  className={`px-3.5 py-1.5 rounded-md font-mono-num text-xs font-bold cursor-pointer ${
                    lang === 'pl'
                      ? 'bg-[#C6FF00] text-[#07090E]'
                      : 'text-slate-400'
                  }`}
                >
                  PL
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChangeLang('en');
                    setMobileMenuOpen(false);
                  }}
                  aria-pressed={lang === 'en'}
                  className={`px-3.5 py-1.5 rounded-md font-mono-num text-xs font-bold cursor-pointer ${
                    lang === 'en'
                      ? 'bg-[#C6FF00] text-[#07090E]'
                      : 'text-slate-400'
                  }`}
                >
                  EN
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onSelectTab('clubs');
                setMobileMenuOpen(false);
              }}
              className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-[#111520] border border-white/10 text-sm font-semibold text-slate-100 cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Heart className="w-4 h-4 text-[#C6FF00]" aria-hidden="true" />
                {t.nav.myClubs}
              </span>
              <span className="font-mono-num text-xs font-bold px-2 py-0.5 rounded bg-[#C6FF00]/15 text-[#C6FF00]">
                {followedCount}
              </span>
            </button>
          </div>
        )}
      </header>

      {/* Native-Style Mobile Bottom Tab Bar with iOS Safe-Area Support */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#07090E]/95 backdrop-blur-xl border-t border-white/10 pb-safe"
      >
        <div className="h-[60px] grid grid-cols-4 items-center px-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl transition-colors cursor-pointer px-1 ${
                  isActive ? 'text-[#C6FF00]' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="mobile-nav-indicator"
                    transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                    className="absolute top-0 left-3 right-3 h-[2px] rounded-full bg-[#C6FF00] shadow-[0_0_8px_rgba(198,255,0,0.9)]"
                    aria-hidden="true"
                  />
                )}
                <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="text-[10px] font-semibold tracking-tight truncate max-w-full">
                  {item.id === 'stats'
                    ? lang === 'pl'
                      ? 'Typy AI'
                      : 'AI Picks'
                    : item.id === 'clubs'
                    ? lang === 'pl'
                      ? 'Kluby'
                      : 'Clubs'
                    : item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
