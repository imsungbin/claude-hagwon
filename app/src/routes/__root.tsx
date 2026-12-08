import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Outlet, createRootRoute, HeadContent, Scripts, Link, useRouter, useRouterState, type ErrorComponentProps } from '@tanstack/react-router'
import baseCss from '../styles/base.css?url'
import { localeStore, m, useUiLocale, useUiLocaleSync } from '../i18n'
import { useHydrated } from '../lib/hydrated'
import { withBase } from '../lib/base'
import { pageHref, siteHref } from '../lib/site-url'
import { SERVER_STORAGE_STATUS, storageStatus, subscribeStorageStatus } from '../lib/storage'
import { ErrorRecovery } from '../components/ErrorRecovery'
import { useSettings } from '../settings/store'
import { BOOT_SCRIPT, useExamPendingRelease } from '../settings/boot'
import { useThemeSync } from '../settings/theme'
import { Icon } from '../components/Icon'
import { LanguageSwitch, SoundControl, ThemeToggle } from '../components/ShellControls'
import { BrandMark } from '../components/BrandMark'
import { HapticSwitch } from '../components/Haptic'
import { NotFound } from '../components/NotFound'
import { SHELL_ATTR, useIsShellPrerender, useShellRender } from '../lib/shell'

const siteUrl: string = import.meta.env.SITE_URL
const shareImage = siteUrl ? siteHref(siteUrl, '/og-image.png') : undefined

export const Route = createRootRoute({
  // Unknown paths match the splat route (routes/$.tsx), which names itself. A route that
  // throws notFound() (e.g. /dev/mascot in production) ends with status 'notFound' and has no
  // head() of its own, so the root names it here.
  head: ({ matches }) => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { name: 'color-scheme', content: 'light dark' },
      // theme-color is rendered by <ThemeColorMeta> in the document head, not here: head()
      // meta is deduped by name, which would keep only one of a light/dark pair.
      { title: matches.some((x) => x._notFound || x.status === 'notFound') ? m.meta_not_found() : m.meta_home() },
      // PageLocationMeta adds the URL once the shell has a concrete route.
      { name: 'description', content: m.meta_description() },
      { property: 'og:type', content: 'website' },
      { property: 'og:site_name', content: m.app_name() },
      { property: 'og:title', content: m.app_name() },
      { property: 'og:description', content: m.meta_description() },
      { property: 'og:locale', content: localeStore.get() === 'en' ? 'en_US' : 'ko_KR' },
      { name: 'twitter:card', content: shareImage ? 'summary_large_image' : 'summary' },
      ...(shareImage ? [
        { property: 'og:image', content: shareImage },
        { property: 'og:image:width', content: '1200' },
        { property: 'og:image:height', content: '630' },
        { property: 'og:image:type', content: 'image/png' },
        { property: 'og:image:alt', content: m.meta_image_alt() },
        { name: 'twitter:image', content: shareImage },
        { name: 'twitter:image:alt', content: m.meta_image_alt() },
      ] : []),
      { name: 'twitter:title', content: m.app_name() },
      { name: 'twitter:description', content: m.meta_description() },
    ],
    links: [
      { rel: 'stylesheet', href: baseCss },
      { rel: 'icon', href: withBase('/favicon.ico'), sizes: '32x32' },
      { rel: 'icon', href: withBase('/favicon.svg'), type: 'image/svg+xml' },
      { rel: 'apple-touch-icon', href: withBase('/apple-touch-icon.png') },
      { rel: 'manifest', href: withBase('/manifest.webmanifest') },
    ],
  }),
  component: RootComponent,
  // Only when the shell itself fails to render; screens use the router's defaultErrorComponent.
  errorComponent: RootError,
  notFoundComponent: NotFound,
})

/** Routes that take over the whole screen (the shell gets out of the way). */
const FOCUS_ROUTES = ['/exam/session']

function RootComponent() {
  useUiLocaleSync()
  useThemeSync()
  useExamPendingRelease()
  const locale = useUiLocale()
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  // Location-neutral while rendering or hydrating the SPA shell (see lib/shell.ts).
  const neutral = useShellRender()
  const focus = !neutral && FOCUS_ROUTES.includes(pathname.replace(/\/$/, ''))
  const announcement = useRouteFocus()
  useKeepFocusAcrossRemount(locale)
  return (
    <RootDocument lang={locale}>
      {/* Remount on locale change so every m.*() call re-renders in the new language. */}
      <div className="app" key={locale} data-shell={focus ? 'focus' : 'site'}>
        {!focus && (
          <a className="skip-link" href="#main">
            {m.nav_skip()}
          </a>
        )}
        {!focus && <SiteHeader neutral={neutral} />}
        <StorageWarning />
        <main id="main" tabIndex={-1}>
          {/* The shell renders an empty <main>, and so does the hydration render of a page
              booted from it; the route mounts right after. Hydrating <Outlet/> there would
              race the router (its client load can update the route boundary before React
              hydrates it, React error #418). Shell-served pages are client-rendered anyway. */}
          {neutral ? null : <Outlet />}
        </main>
        {!focus && <SiteFooter />}
      </div>
      <p className="visually-hidden" aria-live="polite" aria-atomic="true">
        {announcement}
      </p>
      <HapticSwitch />
    </RootDocument>
  )
}

/**
 * After an in-app navigation (not the first load), move focus to the new page so keyboard
 * and screen-reader users start there: the #hash target when there is one, else the page's
 * h1, else <main>. Pages that place focus themselves (practice puts it on the question sheet)
 * keep theirs. When no heading takes focus, the page title is announced instead.
 * Focus targets get tabindex="-1" and data-focus-target (no ring: they are not controls).
 */
function useRouteFocus(): string {
  const router = useRouter()
  const [announcement, setAnnouncement] = useState('')
  useEffect(
    () =>
      // onRendered fires once the new route has committed, so the old page is gone. The first
      // load has no fromLocation; search-only changes (e.g. ?start= being dropped) keep the path,
      // and so does the router's own trailing-slash fix-up on a direct load (/x/ → /x), which can
      // land before hydration finishes and must not touch the server-rendered heading.
      router.subscribe('onRendered', (e) => {
        if (!e.fromLocation || !e.pathChanged) return
        if (e.fromLocation.pathname.replace(/\/$/, '') === e.toLocation.pathname.replace(/\/$/, '')) return
        const main = document.getElementById('main')
        if (!main) return
        const active = document.activeElement
        if (active && active !== main && main.contains(active)) return
        const hash = decodeURIComponent(e.toLocation.hash.replace(/^#/, ''))
        const hashTarget = hash ? document.getElementById(hash) : null
        const target = hashTarget ?? main.querySelector<HTMLElement>('h1')
        if (target) {
          if (!target.hasAttribute('tabindex')) {
            target.setAttribute('tabindex', '-1')
            target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true })
          }
          target.dataset.focusTarget = ''
          target.focus({ preventScroll: true })
          setAnnouncement('')
        } else {
          main.focus({ preventScroll: true })
          // A page still loading has no heading yet: say which page this is instead.
          requestAnimationFrame(() => setAnnouncement(document.title))
        }
      }),
    [router],
  )
  return announcement
}

/**
 * A language switch remounts the whole app (see the `key` above), which would drop focus to
 * <body>. Remember where focus was by its position in the tree (the markup is the same in
 * both languages) and put it back on the same control after the remount.
 */
function useKeepFocusAcrossRemount(locale: string) {
  const path = useRef<number[] | null>(null)
  // The store notifies before React re-renders, while the old tree (and its focus) is intact.
  useEffect(
    () =>
      localeStore.subscribe(() => {
        path.current = treePath(document.activeElement)
      }),
    [],
  )
  useLayoutEffect(() => {
    const p = path.current
    path.current = null
    if (!p) return
    let el: Element | undefined = document.body
    for (const i of p) el = el?.children[i]
    if (el instanceof HTMLElement && document.activeElement !== el) el.focus({ preventScroll: true })
  }, [locale])
}

function treePath(el: Element | null): number[] | null {
  if (!el || el === document.body || !document.body.contains(el)) return null
  const path: number[] = []
  for (let node: Element = el; node !== document.body; ) {
    const parent = node.parentElement
    if (!parent) return null
    path.unshift(Array.prototype.indexOf.call(parent.children, node))
    node = parent
  }
  return path
}

/**
 * A header link. `neutral` (SPA shell, see lib/shell.ts) renders the exact markup of an
 * inactive <Link> as a plain <a>, because the shell cannot know which item is current; the
 * <Link> with its active state takes over right after hydration.
 */
function NavLink({ to, exact, className, neutral, children }: { to: '/' | '/exam' | '/study' | '/settings'; exact?: boolean; className?: string; neutral: boolean; children: ReactNode }) {
  if (neutral)
    return (
      <a href={withBase(to)} className={className}>
        {children}
      </a>
    )
  return (
    <Link to={to} className={className} activeOptions={exact ? { exact: true } : undefined}>
      {children}
    </Link>
  )
}

function SiteHeader({ neutral }: { neutral: boolean }) {
  return (
    <header className="site-header">
      <div className="site-header-inner">
        <NavLink to="/" className="site-title" neutral={neutral}>
          <BrandMark className="site-mark" size={30} />
          <span>{m.app_name()}</span>
        </NavLink>
        <nav className="site-nav" aria-label={m.nav_label()}>
          <ul>
            <li>
              <NavLink to="/" exact neutral={neutral}>
                <Icon name="home" />
                <span>{m.nav_home()}</span>
              </NavLink>
            </li>
            <li>
              <NavLink to="/exam" neutral={neutral}>
                <Icon name="exam" />
                <span>{m.nav_exam()}</span>
              </NavLink>
            </li>
            <li>
              <NavLink to="/study" neutral={neutral}>
                <Icon name="study" />
                <span>{m.nav_study()}</span>
              </NavLink>
            </li>
            <li>
              <NavLink to="/settings" neutral={neutral}>
                <Icon name="settings" />
                <span>{m.nav_settings()}</span>
              </NavLink>
            </li>
          </ul>
        </nav>
        <div className="site-tools">
          <LanguageSwitch />
          <SoundControl />
          <ThemeToggle />
        </div>
      </div>
    </header>
  )
}

function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <p className="site-disclaimer">{m.footer_disclaimer()}</p>
        <ul className="site-footer-links">
          <li>
            <Link to="/sources">{m.footer_sources()}</Link>
          </li>
          <li>
            <Link to="/settings" hash="settings-data">
              {m.footer_data()}
            </Link>
          </li>
        </ul>
      </div>
    </footer>
  )
}

/**
 * Shown only when storage misbehaves: progress cannot be saved (blocked storage, or a write
 * exceeded the quota mid-session), or a store's saved data was unreadable and was reset.
 * Subscribes to the storage status, so it appears as soon as that happens.
 */
function StorageWarning() {
  const hydrated = useHydrated()
  const status = useSyncExternalStore(subscribeStorageStatus, storageStatus, () => SERVER_STORAGE_STATUS)
  if (!hydrated || (status.mode === 'persistent' && status.recovered.length === 0)) return null
  return (
    <p className="storage-warning" role="alert">
      <Icon name="alert" />
      <span>{status.mode === 'persistent' ? m.storage_recovered_warning() : m.storage_memory_warning()}</span>
    </p>
  )
}

/** The shell itself failed: render a bare document with the recovery panel. */
function RootError({ error }: ErrorComponentProps) {
  let lang = 'ko'
  try {
    lang = localeStore.get()
  } catch {
    /* keep the base locale */
  }
  return (
    <RootDocument lang={lang}>
      <div className="app" data-shell="site">
        <main id="main" tabIndex={-1}>
          <ErrorRecovery error={error} />
        </main>
      </div>
    </RootDocument>
  )
}

/**
 * Browser chrome colour per route register: the hex of the surface it sits against.
 * The exam session's top bar (--exam-board), the exam briefing and result ground under the
 * site header (--exam-ground), and the book ground under the header everywhere else
 * (--book-ground). Keep in step with tokens.css.
 */
const THEME_COLORS = {
  session: { light: '#342921', dark: '#110905' },
  exam: { light: '#fbf4ec', dark: '#1b1510' },
  book: { light: '#f8efe6', dark: '#201712' },
} as const

/**
 * Rendered directly in <head> (the router dedupes head() meta by name). 'system' gets the
 * light/dark media pair; a pinned theme gets one tag, so a manual choice overrides the OS.
 * Prerender and hydration use the default ('system'), then the saved theme takes over.
 */
function ThemeColorMeta() {
  const [settings] = useSettings()
  const neutral = useShellRender()
  const path = useRouterState({ select: (s) => s.location.pathname }).replace(/\/$/, '')
  const colors = neutral
    ? THEME_COLORS.book
    : path === '/exam/session' ? THEME_COLORS.session : path === '/exam' || path.startsWith('/exam/') ? THEME_COLORS.exam : THEME_COLORS.book
  if (settings.theme !== 'system') return <meta name="theme-color" content={colors[settings.theme]} />
  return (
    <>
      <meta name="theme-color" content={colors.light} media="(prefers-color-scheme: light)" />
      <meta name="theme-color" content={colors.dark} media="(prefers-color-scheme: dark)" />
    </>
  )
}

/** The fallback HTML serves both unknown paths and private results before the router mounts. */
function PageLocationMeta() {
  const neutral = useShellRender()
  const match = useRouterState({
    select: ({ matches }) => matches.some((item) => item._notFound || item.status === 'notFound') ? undefined : matches.at(-1),
  })
  if (neutral || !match || match.routeId === '/$') {
    return <meta name="robots" content="noindex" />
  }
  const result = match.routeId === '/exam/result/$attemptId'
  const noindex = result || ['/exam/session', '/study/session', '/settings'].includes(match.routeId)
  // Results have no index.html. Their client-side address is the extensionless route itself.
  const canonical = siteUrl && (result ? siteHref(siteUrl, match.pathname) : pageHref(siteUrl, match.pathname))
  return (
    <>
      {noindex && <meta name="robots" content="noindex" />}
      {canonical && <meta property="og:url" content={canonical} />}
      {canonical && <link rel="canonical" href={canonical} />}
    </>
  )
}

function RootDocument({ children, lang }: Readonly<{ children: ReactNode; lang: string }>) {
  // The SPA shell marks itself so the client knows it booted from it (lib/shell.ts).
  const shellMarker = useIsShellPrerender() ? { [SHELL_ATTR]: '' } : undefined
  return (
    // data-theme and data-exam-pending are set before hydration by the boot script
    // (settings/boot.ts). suppressHydrationWarning: those, lang and the shell marker differ by design.
    <html lang={lang} suppressHydrationWarning {...shellMarker}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
        <HeadContent />
        <PageLocationMeta />
        <ThemeColorMeta />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
