import Link from 'next/link';
import { useRouter } from 'next/router';
import { useMemo, useState } from 'react';
import { useAuth } from '@/lib/AuthContext';

const baseLinks = [
  { href: '/', label: 'Ana Sayfa' },
  { href: '/#rows', label: 'Katalog' },
];

export default function Navbar() {
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const navLinks = useMemo(() => {
    const links = [...baseLinks];

    if (user) {
      links.push({ href: '/profile', label: 'Profil' });
    }

    if (user?.role === 'admin') {
      links.push({ href: '/admin/add-anime', label: 'Anime Ekle' });
    }

    return links;
  }, [user]);

  const handleLogout = async () => {
    try {
      setSubmitting(true);
      await logout();
      router.push('/');
    } finally {
      setSubmitting(false);
    }
  };

  const avatarLetter = user?.username?.[0]?.toUpperCase() || '?';

  return (
    <header className="sticky top-0 z-50 border-b border-white/5 bg-black/70 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-10">
          <Link
            href="/"
            className="text-2xl font-black uppercase tracking-[0.18em]"
            style={{ color: '#E50914' }}
          >
            AnimoraX
          </Link>

          <nav className="hidden items-center gap-6 text-sm text-zinc-300 md:flex">
            {navLinks.map((link) => (
              <Link key={link.href} href={link.href} className="transition hover:text-white">
                {link.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="hidden items-center gap-3 md:flex">
          {isLoading ? (
            <div className="h-11 w-28 animate-pulse rounded-full bg-zinc-800" />
          ) : isAuthenticated ? (
            <>
              <div className="flex items-center gap-3 rounded-full border border-white/10 bg-zinc-900/80 px-3 py-2">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E50914] font-bold text-white shadow-lg shadow-red-900/40">
                  {avatarLetter}
                </div>
                <div className="hidden text-sm text-zinc-300 lg:block">
                  <p className="font-semibold text-white">{user.username}</p>
                  <p className="text-xs text-zinc-400">{user.role === 'admin' ? 'Yonetici hesap' : 'Hesap aktif'}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                disabled={submitting}
                className="rounded-full border border-white/10 px-4 py-2 text-sm font-medium text-zinc-200 transition hover:border-[#E50914] hover:text-white disabled:cursor-not-allowed disabled:opacity-70"
              >
                Cikis Yap
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-full border border-white/10 px-4 py-2 text-sm font-medium text-zinc-200 transition hover:border-[#E50914] hover:text-white"
              >
                Giris Yap
              </Link>
              <Link
                href="/register"
                className="rounded-full bg-[#E50914] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#f43f4b]"
              >
                Kayit Ol
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/10 text-white md:hidden"
          onClick={() => setMenuOpen((value) => !value)}
          aria-label="Menuyu ac"
        >
          <span className="text-[10px] font-semibold tracking-[0.08em]">MENU</span>
        </button>
      </div>

      {menuOpen && (
        <div className="border-t border-white/5 bg-zinc-950/95 px-4 py-4 md:hidden">
          <nav className="flex flex-col gap-3 text-sm text-zinc-300">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="rounded-2xl border border-white/5 px-4 py-3 transition hover:border-[#E50914]/40 hover:text-white"
                onClick={() => setMenuOpen(false)}
              >
                {link.label}
              </Link>
            ))}

            {isAuthenticated ? (
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-2xl bg-[#E50914] px-4 py-3 text-left font-semibold text-white"
              >
                Cikis Yap ({avatarLetter})
              </button>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-2xl border border-white/5 px-4 py-3 transition hover:border-[#E50914]/40 hover:text-white"
                  onClick={() => setMenuOpen(false)}
                >
                  Giris Yap
                </Link>
                <Link
                  href="/register"
                  className="rounded-2xl bg-[#E50914] px-4 py-3 font-semibold text-white"
                  onClick={() => setMenuOpen(false)}
                >
                  Kayit Ol
                </Link>
              </>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
