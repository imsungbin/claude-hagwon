/** SITE_URL already includes the deployment subpath. Router match paths are relative to it. */
export function siteHref(siteUrl: string, path: string): string {
  return new URL(siteUrl.replace(/\/+$/, '') + '/' + path.replace(/^\/+/, '')).href
}

/** Pages serves a prerendered index.html at its directory's trailing-slash URL. */
export function pageHref(siteUrl: string, pathname: string): string {
  return siteHref(siteUrl, pathname.replace(/\/+$/, '') + '/')
}
