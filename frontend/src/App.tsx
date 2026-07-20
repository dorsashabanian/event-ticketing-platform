import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthProvider, RequireAuth } from "./auth";
import { Layout } from "./Layout";
import { AccountPage, AdminPage, AuthPage, CheckoutPage, EventDetailsPage, EventsPage, HomePage, NotFoundPage, OrganizerPage, SeatSelectionPage, TicketPage, TicketsPage, WaitingRoomPage } from "./pages";

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: 1 } } });

export function App() {
  return <QueryClientProvider client={queryClient}><AuthProvider><BrowserRouter><Routes><Route element={<Layout />}><Route index element={<HomePage />} /><Route path="events" element={<EventsPage />} /><Route path="events/:eventId" element={<EventDetailsPage />} /><Route path="login" element={<AuthPage mode="login" />} /><Route path="register" element={<AuthPage mode="register" />} /><Route path="waiting-room/:eventId" element={<RequireAuth><WaitingRoomPage /></RequireAuth>} /><Route path="events/:eventId/seats" element={<RequireAuth><SeatSelectionPage /></RequireAuth>} /><Route path="checkout/:reservationId" element={<RequireAuth><CheckoutPage /></RequireAuth>} /><Route path="tickets" element={<RequireAuth><TicketsPage /></RequireAuth>} /><Route path="tickets/:ticketId" element={<RequireAuth><TicketPage /></RequireAuth>} /><Route path="account" element={<RequireAuth><AccountPage /></RequireAuth>} /><Route path="organizer" element={<RequireAuth roles={["ORGANIZER", "ADMIN"]}><OrganizerPage /></RequireAuth>} /><Route path="admin" element={<RequireAuth roles={["ADMIN"]}><AdminPage /></RequireAuth>} /><Route path="*" element={<NotFoundPage />} /></Route></Routes></BrowserRouter></AuthProvider></QueryClientProvider>;
}
