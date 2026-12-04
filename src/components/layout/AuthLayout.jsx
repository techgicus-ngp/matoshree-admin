import { env } from '@/config/env';
import { Ridge } from '@/components/brand/Ridge';

/** Split-screen wrapper shared by the login and registration pages. */
export function AuthLayout({ children }) {
  return (
    <div className="auth-split">
      <aside className="auth-aside">
        <div className="auth-aside-text">
          <h2>Every plot, every layout, in one place.</h2>
          <p>Track plot status, set prices and manage your layout galleries.</p>
        </div>
        <Ridge className="auth-ridge" />
        <small className="auth-copy">© {new Date().getFullYear()} {env.appName}</small>
      </aside>
      <main className="auth-main">
        <div className="auth-wrap">
          <img className="auth-logo" src="/logo.png" alt="Maatoshree Land Developers" />
          {children}
        </div>
      </main>
    </div>
  );
}
