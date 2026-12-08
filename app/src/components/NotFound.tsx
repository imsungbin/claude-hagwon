import { Link } from '@tanstack/react-router'
import { m } from '../i18n'

/** The 404 page: the splat route (routes/$.tsx) and the root's notFoundComponent render it. */
export function NotFound() {
  return (
    <section className="page page-not-found" aria-labelledby="not-found-h">
      <div className="not-found-board" data-surface="board" aria-hidden="true">
        <span>404</span>
      </div>
      <h1 id="not-found-h">{m.not_found()}</h1>
      <p className="lead">{m.not_found_desc()}</p>
      <div className="actions">
        <Link to="/" className="cta" data-variant="primary">
          {m.common_back_home()}
        </Link>
        <Link to="/exam" className="cta" data-variant="secondary">
          {m.not_found_exam()}
        </Link>
      </div>
    </section>
  )
}
