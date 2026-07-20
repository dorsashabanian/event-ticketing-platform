import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { z } from "zod";
import { ApiError, checkoutApi, eventApi, getSavedTickets, reservationApi, saveTicket, searchEvents, waitingRoomApi } from "./api";
import { useAuth } from "./auth";
import type { EventRecord, Reservation } from "./types";

function ErrorNotice({ error }: { error: unknown }) {
  return <div className="notice error" role="alert">{error instanceof Error ? error.message : "Something went wrong."}</div>;
}

function EventCard({ event }: { event: EventRecord }) {
  const date = new Date(event.startsAt);
  return <article className="event-card">
    <div className="event-art" aria-hidden="true"><span>{event.category.slice(0, 2).toUpperCase()}</span></div>
    <div className="event-card-body">
      <span className="eyebrow">{event.category}</span>
      <h3><Link to={`/events/${event.id}`}>{event.title}</Link></h3>
      <p>{date.toLocaleDateString(undefined, { dateStyle: "medium" })} · {event.city}</p>
      <div className="card-meta"><strong>From ${event.minPrice}</strong><span>{event.availableSeats} seats left</span></div>
    </div>
  </article>;
}

export function HomePage() {
  const params = new URLSearchParams({ pageSize: "6", onlyAvailable: "true" });
  const query = useQuery({ queryKey: ["events", "featured"], queryFn: () => searchEvents(params) });
  return <>
    <section className="hero">
      <div><span className="eyebrow light">Live experiences, fairly booked</span><h1>Your next unforgettable night starts here.</h1><p>Discover concerts, theatre, sport, and culture. Reserve with confidence through fair queues and secure seat locks.</p><Link className="button hero-button" to="/events">Explore events <span aria-hidden="true">→</span></Link></div>
      <div className="hero-orbit" aria-hidden="true"><div className="ticket-shape"><span>ADMIT ONE</span><strong>STAGE<br/>PASS</strong><small>LIVE · 2026</small></div></div>
    </section>
    <section className="section"><div className="section-heading"><div><span className="eyebrow">Handpicked</span><h2>Upcoming events</h2></div><Link to="/events">View all events →</Link></div>
      {query.isLoading && <div className="state-card">Loading events…</div>}
      {query.error && <ErrorNotice error={query.error} />}
      {query.data?.results.length === 0 && <div className="state-card"><h3>No published events yet</h3><p>An organizer can add one from the organizer workspace, or use the catalog API.</p></div>}
      <div className="event-grid">{query.data?.results.map((event) => <EventCard key={event.id} event={event} />)}</div>
    </section>
    <section className="trust-strip"><div><strong>Fair waiting rooms</strong><span>Traffic spikes never decide who wins.</span></div><div><strong>Protected seat locks</strong><span>Your selection stays yours during checkout.</span></div><div><strong>Verifiable tickets</strong><span>Every ticket carries a signed QR code.</span></div></section>
  </>;
}

export function EventsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [queryText, setQueryText] = useState(searchParams.get("q") ?? "");
  useEffect(() => { const id = setTimeout(() => { const next = new URLSearchParams(searchParams); queryText ? next.set("q", queryText) : next.delete("q"); next.set("page", "1"); setSearchParams(next, { replace: true }); }, 350); return () => clearTimeout(id); }, [queryText]);
  const query = useQuery({ queryKey: ["events", searchParams.toString()], queryFn: () => searchEvents(searchParams) });
  const update = (key: string, value: string) => { const next = new URLSearchParams(searchParams); value ? next.set(key, value) : next.delete(key); setSearchParams(next); };
  return <section className="section page-section"><div className="page-title"><span className="eyebrow">Find your crowd</span><h1>Explore events</h1><p>Search the catalog and find something worth remembering.</p></div>
    <div className="filters"><label>Search<input value={queryText} onChange={(event) => setQueryText(event.target.value)} placeholder="Artist or event" /></label><label>Category<input value={searchParams.get("category") ?? ""} onChange={(event) => update("category", event.target.value)} placeholder="Music, sport…" /></label><label>City<input value={searchParams.get("city") ?? ""} onChange={(event) => update("city", event.target.value)} placeholder="City" /></label><label className="checkbox"><input type="checkbox" checked={searchParams.get("onlyAvailable") === "true"} onChange={(event) => update("onlyAvailable", event.target.checked ? "true" : "")} /> Available only</label></div>
    <div className="results-line"><strong>{query.data?.total ?? 0} events</strong><span>Sorted by soonest date</span></div>
    {query.isLoading && <div className="state-card">Searching events…</div>}{query.error && <ErrorNotice error={query.error} />}
    <div className="event-grid">{query.data?.results.map((event) => <EventCard key={event.id} event={event} />)}</div>
    {query.data?.results.length === 0 && <div className="state-card"><h3>No events match those filters</h3><button className="button ghost" onClick={() => { setQueryText(""); setSearchParams({}); }}>Clear filters</button></div>}
  </section>;
}

export function EventDetailsPage() {
  const { eventId = "" } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const query = useQuery({ queryKey: ["event", eventId], queryFn: () => eventApi.get(eventId) });
  if (query.isLoading) return <div className="state-card page-section">Loading event…</div>;
  if (query.error || !query.data) return <section className="section page-section"><ErrorNotice error={query.error} /></section>;
  const event = query.data;
  return <section className="event-detail"><div className="detail-banner"><span className="eyebrow light">{event.category}</span><h1>{event.title}</h1><p>{event.city} · {new Date(event.startsAt).toLocaleString(undefined, { dateStyle: "full", timeStyle: "short" })}</p></div><div className="detail-layout"><article><h2>About this event</h2><p>Get ready for a live experience at venue {event.venueId}. Seat availability is checked again when you reserve.</p><h3>Booking protection</h3><p>Your selected seats receive a temporary Redis-backed lock while you complete checkout.</p></article><aside className="booking-card"><span>Tickets from</span><strong>${event.minPrice}</strong><p>{event.availableSeats} seats currently available</p><button className="button wide" onClick={() => navigate(user ? `/waiting-room/${event.id}` : "/login", { state: { from: `/events/${event.id}` } })}>Choose seats</button></aside></div></section>;
}

const credentialsSchema = z.object({ email: z.string().email(), password: z.string().min(8, "Use at least 8 characters") });

export function AuthPage({ mode }: { mode: "login" | "register" }) {
  const { user, login, register } = useAuth(); const navigate = useNavigate(); const location = useLocation();
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/" replace />;
  const submit = async (event: FormEvent) => { event.preventDefault(); setError(""); const parsed = credentialsSchema.safeParse({ email, password }); if (!parsed.success) { setError(parsed.error.issues[0].message); return; } setBusy(true); try { await (mode === "login" ? login(email, password) : register(email, password)); navigate((location.state as { from?: string } | null)?.from ?? "/"); } catch (reason) { setError(reason instanceof Error ? reason.message : "Authentication failed"); } finally { setBusy(false); } };
  return <section className="auth-page"><form className="auth-card" onSubmit={submit}><span className="eyebrow">Welcome {mode === "login" ? "back" : "in"}</span><h1>{mode === "login" ? "Log in to StagePass" : "Create your account"}</h1><p>{mode === "login" ? "Continue to your reservations and tickets." : "Join as a buyer. Organizer access is assigned by an administrator."}</p>{error && <div className="notice error">{error}</div>}<label>Email<input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label><label>Password<input required type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} /></label><button className="button wide" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Log in" : "Create account"}</button><small>{mode === "login" ? <>New here? <Link to="/register">Create an account</Link></> : <>Already registered? <Link to="/login">Log in</Link></>}</small></form></section>;
}

export function WaitingRoomPage() {
  const { eventId = "" } = useParams(); const { user } = useAuth(); const navigate = useNavigate();
  const storageKey = `queue:${eventId}`; const [queueId, setQueueId] = useState(() => sessionStorage.getItem(storageKey));
  const join = useMutation({ mutationFn: () => waitingRoomApi.join(eventId, user!.id), onSuccess(data) { sessionStorage.setItem(storageKey, data.queueId); setQueueId(data.queueId); if (data.status === "ADMITTED") navigate(`/events/${eventId}/seats`); } });
  const status = useQuery({ queryKey: ["queue", eventId, queueId], queryFn: () => waitingRoomApi.status(eventId, queueId!), enabled: Boolean(queueId), refetchInterval: (query) => query.state.data?.status === "WAITING" ? 2000 : false });
  useEffect(() => { if (status.data?.status === "ADMITTED") navigate(`/events/${eventId}/seats`); if (status.data?.status === "EXPIRED") { sessionStorage.removeItem(storageKey); setQueueId(null); } }, [status.data?.status]);
  return <section className="center-page"><div className="queue-card"><div className="queue-icon">⌛</div><span className="eyebrow">Fair access</span><h1>{queueId ? "You’re in line" : "Join the waiting room"}</h1><p>{queueId ? "Keep this page open. We check your position automatically every two seconds." : "The queue protects booking services during busy releases."}</p>{join.error && <ErrorNotice error={join.error} />}{status.error && <ErrorNotice error={status.error} />}{queueId ? <div className="position"><span>Current position</span><strong>{status.data?.position ?? "…"}</strong><small>Status: {status.data?.status ?? "checking"}</small></div> : <button className="button wide" disabled={join.isPending} onClick={() => join.mutate()}>{join.isPending ? "Joining…" : "Join queue"}</button>}</div></section>;
}

const seats = Array.from({ length: 40 }, (_, index) => `${String.fromCharCode(65 + Math.floor(index / 8))}-${(index % 8) + 1}`);
export function SeatSelectionPage() {
  const { eventId = "" } = useParams(); const { user } = useAuth(); const navigate = useNavigate(); const [selected, setSelected] = useState<string[]>([]);
  const mutation = useMutation({ mutationFn: () => reservationApi.create(eventId, user!.id, selected), onSuccess(result) { sessionStorage.setItem(`reservation:${result.id}`, JSON.stringify(result)); navigate(`/checkout/${result.id}`); } });
  const toggle = (seat: string) => setSelected((current) => current.includes(seat) ? current.filter((id) => id !== seat) : current.length < 6 ? [...current, seat] : current);
  return <section className="section page-section"><div className="page-title"><span className="eyebrow">Temporary prototype layout</span><h1>Select your seats</h1><p>The backend does not yet expose venue geometry, so this accessible grid sends stable seat IDs to the reservation engine.</p></div><div className="seat-layout"><div className="screen">STAGE</div><div className="seat-grid">{seats.map((seat) => <button key={seat} className={`seat ${selected.includes(seat) ? "selected" : ""}`} aria-pressed={selected.includes(seat)} onClick={() => toggle(seat)}>{seat}</button>)}</div><div className="seat-legend"><span><i className="available"/>Available</span><span><i className="selected"/>Selected</span></div></div>{mutation.error && <ErrorNotice error={mutation.error} />}<div className="selection-bar"><div><strong>{selected.length} seats selected</strong><span>{selected.join(", ") || "Choose up to 6 seats"}</span></div><button className="button" disabled={!selected.length || mutation.isPending} onClick={() => mutation.mutate()}>{mutation.isPending ? "Locking seats…" : "Reserve seats"}</button></div></section>;
}

function loadReservation(id: string): Reservation | undefined { try { return JSON.parse(sessionStorage.getItem(`reservation:${id}`) ?? "") as Reservation; } catch { return undefined; } }
export function CheckoutPage() {
  const { reservationId = "" } = useParams(); const navigate = useNavigate(); const [paymentToken, setPaymentToken] = useState("sandbox-ok"); const stored = loadReservation(reservationId);
  const query = useQuery({ queryKey: ["reservation", reservationId], queryFn: () => reservationApi.get(reservationId), initialData: stored }); const reservation = query.data;
  const seconds = useCountdown(reservation?.expiresAt); const amount = (reservation?.seatIds.length ?? 0) * 50;
  const mutation = useMutation({ mutationFn: () => checkoutApi.checkout(reservation!, amount, paymentToken), onSuccess(result) { if (result.status === "CONFIRMED" && result.ticketId && result.qrHash) { saveTicket({ ticketId: result.ticketId, reservationId, qrHash: result.qrHash, eventId: reservation?.eventId, issuedAt: Date.now() }); navigate(`/tickets/${result.ticketId}`); } } });
  if (query.isLoading || !reservation) return <div className="state-card page-section">Loading reservation…</div>;
  return <section className="section page-section"><div className="checkout-grid"><div><span className="eyebrow">Secure checkout</span><h1>Complete your booking</h1><div className={`countdown ${seconds < 60 ? "urgent" : ""}`}>Seat lock expires in <strong>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</strong></div><form className="payment-card" onSubmit={(event) => { event.preventDefault(); mutation.mutate(); }}><h2>Sandbox payment</h2><p>No card data is collected. Use <code>fail</code> only if the backend mock is configured to decline it.</p><label>Payment token<input value={paymentToken} onChange={(event) => setPaymentToken(event.target.value)} required /></label>{mutation.error && <ErrorNotice error={mutation.error} />}{mutation.data?.status === "CANCELLED" && <div className="notice error">Payment failed: {mutation.data.failureReason}. The reservation was released.</div>}<button className="button wide" disabled={mutation.isPending || seconds === 0}>{mutation.isPending ? "Processing…" : `Pay $${amount}`}</button></form></div><aside className="order-card"><h2>Order summary</h2><p>Reservation <code>{reservation.id.slice(0, 8)}</code></p>{reservation.seatIds.map((seat) => <div className="line-item" key={seat}><span>Seat {seat}</span><strong>$50</strong></div>)}<div className="line-item total"><span>Total</span><strong>${amount}</strong></div></aside></div></section>;
}

function useCountdown(expiresAt?: number) { const [seconds, setSeconds] = useState(0); useEffect(() => { const update = () => setSeconds(Math.max(0, Math.ceil(((expiresAt ?? 0) - Date.now()) / 1000))); update(); const id = setInterval(update, 1000); return () => clearInterval(id); }, [expiresAt]); return seconds; }

export function TicketsPage() { const tickets = getSavedTickets(); return <section className="section page-section"><div className="page-title"><span className="eyebrow">Your passes</span><h1>My tickets</h1><p>Tickets issued during this browser session are stored locally until the backend adds a buyer ticket-list endpoint.</p></div>{tickets.length ? <div className="ticket-list">{tickets.map((ticket) => <Link className="ticket-row" to={`/tickets/${ticket.ticketId}`} key={ticket.ticketId}><div><strong>Ticket {ticket.ticketId.slice(0, 8)}</strong><span>Reservation {ticket.reservationId.slice(0, 8)}</span></div><span>View QR →</span></Link>)}</div> : <div className="state-card"><h3>No tickets yet</h3><Link className="button" to="/events">Find an event</Link></div>}</section>; }

export function TicketPage() { const { ticketId = "" } = useParams(); const ticket = getSavedTickets().find((item) => item.ticketId === ticketId); if (!ticket) return <section className="section page-section"><div className="state-card"><h2>Ticket not found in this browser</h2><Link to="/tickets">Back to tickets</Link></div></section>; const value = JSON.stringify({ ticketId: ticket.ticketId, qrHash: ticket.qrHash }); return <section className="center-page"><article className="digital-ticket"><span className="eyebrow">Admission ticket</span><h1>You're going!</h1><div className="qr"><QRCodeSVG value={value} size={210} level="H" /></div><code>{ticket.ticketId}</code><p>Present this signed QR code at entry. Never share it publicly.</p><button className="button ghost" onClick={() => window.print()}>Print ticket</button></article></section>; }

export function AccountPage() { const { user } = useAuth(); return <section className="section page-section"><div className="page-title"><span className="eyebrow">Account</span><h1>Your profile</h1></div><div className="profile-card"><dl><div><dt>Email</dt><dd>{user?.email}</dd></div><div><dt>Role</dt><dd>{user?.role}</dd></div><div><dt>User ID</dt><dd><code>{user?.id}</code></dd></div></dl><p className="muted">Profile editing, refresh tokens, and notification preferences require the next identity backend phase.</p></div></section>; }

export function OrganizerPage() { return <section className="section page-section"><div className="page-title"><span className="eyebrow">Organizer workspace</span><h1>Create an event</h1><p>Current backend support includes basic event creation. Venue layouts, ownership, pricing tiers, publishing workflow, and analytics remain blocked by backend Phase 3.</p></div><OrganizerForm /></section>; }
function OrganizerForm() { const mutation = useMutation({ mutationFn: eventApi.create }); const [form, setForm] = useState({ title: "", category: "Music", city: "", venueId: crypto.randomUUID(), startsAt: "", minPrice: "50", availableSeats: "100" }); const field = (key: keyof typeof form) => ({ value: form[key], onChange: (event: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: event.target.value }) }); return <form className="organizer-form" onSubmit={(event) => { event.preventDefault(); mutation.mutate({ title: form.title, category: form.category, city: form.city, venueId: form.venueId, startsAt: new Date(form.startsAt).getTime(), minPrice: Number(form.minPrice), availableSeats: Number(form.availableSeats), status: "PUBLISHED" }); }}><div className="form-grid"><label>Event title<input required {...field("title")} /></label><label>Category<input required {...field("category")} /></label><label>City<input required {...field("city")} /></label><label>Date and time<input required type="datetime-local" {...field("startsAt")} /></label><label>Starting price<input required type="number" min="0" {...field("minPrice")} /></label><label>Available seats<input required type="number" min="1" {...field("availableSeats")} /></label></div>{mutation.error && <ErrorNotice error={mutation.error} />}{mutation.data && <div className="notice success">Published “{mutation.data.title}”. <Link to={`/events/${mutation.data.id}`}>View event</Link></div>}<button className="button" disabled={mutation.isPending}>Publish basic event</button></form>; }

export function AdminPage() { const health = useQuery({ queryKey: ["health"], queryFn: () => fetch("/api/health").then((response) => response.json()) }); return <section className="section page-section"><div className="page-title"><span className="eyebrow">Administration</span><h1>Operations overview</h1><p>User management, audit logs, and DLQ administration require backend APIs that are not implemented yet.</p></div><div className="metric-grid"><div><span>API gateway</span><strong>{health.data?.status ?? "checking"}</strong></div><div><span>Role</span><strong>Administrator</strong></div><div><span>Backend readiness</span><strong>Prototype</strong></div></div></section>; }

export function NotFoundPage() { return <section className="center-page"><div className="state-card"><span className="eyebrow">404</span><h1>That page missed the show.</h1><Link className="button" to="/">Return home</Link></div></section>; }
