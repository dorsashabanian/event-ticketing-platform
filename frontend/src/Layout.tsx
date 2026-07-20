import { Link, NavLink, Outlet } from "react-router-dom";
import { useAuth } from "./auth";

export function Layout() {
  const { user, logout } = useAuth();
  return (
    <div className="app-shell">
      <header className="site-header">
        <Link className="brand" to="/" aria-label="StagePass home"><span>SP</span> StagePass</Link>
        <nav aria-label="Primary navigation">
          <NavLink to="/events">Events</NavLink>
          {user && <NavLink to="/tickets">My tickets</NavLink>}
          {user?.role === "ORGANIZER" && <NavLink to="/organizer">Organizer</NavLink>}
          {user?.role === "ADMIN" && <NavLink to="/admin">Admin</NavLink>}
        </nav>
        <div className="account-actions">
          {user ? (
            <><Link to="/account">{user.email}</Link><button className="button ghost" onClick={logout}>Log out</button></>
          ) : (
            <><Link to="/login">Log in</Link><Link className="button small" to="/register">Create account</Link></>
          )}
        </div>
      </header>
      <main><Outlet /></main>
      <footer><span>StagePass</span><span>Secure tickets. Fair queues. Great nights.</span></footer>
    </div>
  );
}
