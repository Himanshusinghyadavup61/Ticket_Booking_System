import { CalendarDays, MapPin, RotateCcw, Search, Ticket, Users } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { EventItem, EventSearchFilters } from '../types/api';
import { formatCurrency, formatDateTime, isEventStarted } from '../utils/format';

const INITIAL_FILTERS: EventSearchFilters = {
  name: '',
  venue: '',
  category: '',
  startDate: '',
  endDate: '',
  minPrice: '',
  maxPrice: ''
};

export function EventsPage() {
  const { token } = useAuth();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [filters, setFilters] = useState<EventSearchFilters>(INITIAL_FILTERS);
  const [ticketInputs, setTicketInputs] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [bookingEventId, setBookingEventId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadUpcoming = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const list = await apiClient.getUpcomingEvents(token);
      setEvents(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load events');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadUpcoming();
  }, [loadUpcoming]);

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setLoading(true);
    setError(null);
    setFeedback(null);
    try {
      const hasAnyFilter = Object.values(filters).some((v) => v && v.trim() !== '');
      const list = hasAnyFilter
        ? await apiClient.searchEvents(token, filters)
        : await apiClient.getUpcomingEvents(token);
      setEvents(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to search events');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setFilters(INITIAL_FILTERS);
    setFeedback(null);
    void loadUpcoming();
  };

  const getTicketCount = (event: EventItem): number => {
    const raw = ticketInputs[event.id] ?? '1';
    const parsed = Number.parseInt(raw, 10);
    if (Number.isNaN(parsed) || event.seatsAvailable <= 0) return 1;
    return Math.min(Math.max(1, parsed), event.seatsAvailable);
  };

  const setTicketInput = (eventId: number, value: string) => {
    setTicketInputs((prev) => ({ ...prev, [eventId]: value }));
  };

  const handleBook = async (event: EventItem) => {
    if (!token) return;
    const count = getTicketCount(event);
    setBookingEventId(event.id);
    setError(null);
    setFeedback(null);
    try {
      const booking = await apiClient.bookTickets(token, event.id, count);
      setFeedback(
        `Booked ${booking.tickets} ticket${booking.tickets > 1 ? 's' : ''} for "${event.name}" (${formatCurrency(booking.totalPrice)}).`
      );
      setTicketInput(event.id, '1');
      await loadUpcoming();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Booking failed');
    } finally {
      setBookingEventId(null);
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white">Upcoming Events</h1>
          <p className="mt-1 text-sm text-slate-400">
            Browse live concerts, conferences, sports, and theatre shows—then reserve your seats.
          </p>
        </div>
        <div className="text-sm text-slate-400">
          Showing <span className="font-semibold text-white">{events.length}</span> event
          {events.length === 1 ? '' : 's'}
        </div>
      </div>

      <form
        onSubmit={handleSearch}
        aria-label="Search and filter events"
        className="mb-8 rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-lg"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="filter-name" className="mb-1 block text-xs font-medium text-slate-400">
              Event Name
            </label>
            <input
              id="filter-name"
              type="text"
              value={filters.name ?? ''}
              onChange={(e) => setFilters((f) => ({ ...f, name: e.target.value }))}
              placeholder="Search by name..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="filter-venue" className="mb-1 block text-xs font-medium text-slate-400">
              Venue
            </label>
            <input
              id="filter-venue"
              type="text"
              value={filters.venue ?? ''}
              onChange={(e) => setFilters((f) => ({ ...f, venue: e.target.value }))}
              placeholder="Any venue..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="filter-category" className="mb-1 block text-xs font-medium text-slate-400">
              Category
            </label>
            <select
              id="filter-category"
              value={filters.category ?? ''}
              onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
            >
              <option value="">All Categories</option>
              <option value="concert">Concert</option>
              <option value="conference">Conference</option>
              <option value="sports">Sports</option>
              <option value="theatre">Theatre</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="filter-min-price" className="mb-1 block text-xs font-medium text-slate-400">
                Min Price ($)
              </label>
              <input
                id="filter-min-price"
                type="number"
                min={0}
                step="0.01"
                value={filters.minPrice ?? ''}
                onChange={(e) => setFilters((f) => ({ ...f, minPrice: e.target.value }))}
                placeholder="0"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="filter-max-price" className="mb-1 block text-xs font-medium text-slate-400">
                Max Price ($)
              </label>
              <input
                id="filter-max-price"
                type="number"
                min={0}
                step="0.01"
                value={filters.maxPrice ?? ''}
                onChange={(e) => setFilters((f) => ({ ...f, maxPrice: e.target.value }))}
                placeholder="Any"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="filter-start-date" className="mb-1 block text-xs font-medium text-slate-400">
              From Date
            </label>
            <input
              id="filter-start-date"
              type="date"
              value={filters.startDate ?? ''}
              onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value }))}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="filter-end-date" className="mb-1 block text-xs font-medium text-slate-400">
              To Date
            </label>
            <input
              id="filter-end-date"
              type="date"
              value={filters.endDate ?? ''}
              onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value }))}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex items-end gap-2 sm:col-span-2">
            <button
              type="submit"
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500"
            >
              <Search className="h-4 w-4" />
              Search Events
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-4 py-2 text-sm font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white"
            >
              <RotateCcw className="h-4 w-4" />
              Reset
            </button>
          </div>
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="mb-6 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
        >
          {error}
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className="mb-6 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300"
        >
          {feedback}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-64 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50"
            />
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-12 text-center">
          <Ticket className="mx-auto h-10 w-10 text-slate-600" />
          <h2 className="mt-3 text-lg font-semibold text-slate-200">No events found</h2>
          <p className="mt-1 text-sm text-slate-400">
            Try adjusting your filters or resetting to view all upcoming events.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {events.map((event) => {
            const soldOut = event.seatsAvailable <= 0;
            const started = isEventStarted(event.dateTime);
            const disabled = soldOut || started || bookingEventId === event.id;
            const selectedTickets = getTicketCount(event);
            const liveTotal = event.ticketPrice * selectedTickets;

            return (
              <article
                key={event.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-lg transition hover:border-slate-700"
              >
                <div>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="rounded-full border border-indigo-500/30 bg-indigo-500/15 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-indigo-300">
                      {event.category}
                    </span>
                    <span className="font-mono text-xs text-slate-400">{event.eventCode}</span>
                  </div>

                  <h2 className="text-xl font-bold text-white">{event.name}</h2>

                  <div className="mt-3 space-y-2 text-sm text-slate-300">
                    <div className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
                      <span>{event.venue}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" />
                      <span>{formatDateTime(event.dateTime)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Users className="h-4 w-4 shrink-0 text-slate-400" />
                      {soldOut ? (
                        <span className="font-semibold text-rose-400">Sold Out</span>
                      ) : (
                        <span>
                          <strong className="text-white">{event.seatsAvailable}</strong> seats available
                        </span>
                      )}
                      {started && (
                        <span className="ml-auto rounded-full bg-slate-800 px-2 py-0.5 text-xs text-amber-300">
                          Already Started
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-6 border-t border-slate-800 pt-4">
                  <div className="mb-3 flex items-baseline justify-between">
                    <span className="text-xs uppercase tracking-wider text-slate-400">
                      Ticket Price
                    </span>
                    <span className="text-lg font-bold text-white">
                      {formatCurrency(event.ticketPrice)}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex-1">
                      <label
                        htmlFor={`tickets-${event.id}`}
                        className="sr-only"
                      >
                        Tickets for {event.name}
                      </label>
                      <input
                        id={`tickets-${event.id}`}
                        aria-label={`Tickets for ${event.name}`}
                        type="number"
                        min={1}
                        max={Math.max(1, event.seatsAvailable)}
                        disabled={soldOut || started}
                        value={ticketInputs[event.id] ?? '1'}
                        onChange={(e) => setTicketInput(event.id, e.target.value)}
                        onBlur={() => setTicketInput(event.id, String(getTicketCount(event)))}
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none disabled:opacity-50"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => void handleBook(event)}
                      className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                    >
                      {bookingEventId === event.id ? 'Booking...' : 'Book'}
                    </button>
                  </div>

                  <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
                    <span>Live Total</span>
                    <span className="font-semibold text-indigo-300">
                      {formatCurrency(liveTotal)}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
