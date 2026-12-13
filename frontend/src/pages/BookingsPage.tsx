import { CalendarDays, MapPin, Ticket, XCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { BookingWithEvent } from '../types/api';
import { formatCurrency, formatDateTime, isEventStarted } from '../utils/format';

export function BookingsPage() {
  const { token } = useAuth();
  const [bookings, setBookings] = useState<BookingWithEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadBookings = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const list = await apiClient.getMyBookings(token);
      setBookings(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load bookings');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  const handleCancel = async (booking: BookingWithEvent) => {
    if (!token) return;
    setCancellingId(booking.id);
    setError(null);
    setFeedback(null);
    try {
      await apiClient.cancelBooking(token, booking.id);
      setFeedback(`Cancelled booking for "${booking.eventName}" and returned ${booking.tickets} seats.`);
      await loadBookings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel booking');
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-white">My Bookings</h1>
        <p className="mt-1 text-sm text-slate-400">
          Review your confirmed reservations and cancel eligible upcoming bookings.
        </p>
      </div>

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
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-32 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50"
            />
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-12 text-center">
          <Ticket className="mx-auto h-10 w-10 text-slate-600" />
          <h2 className="mt-3 text-lg font-semibold text-slate-200">No bookings yet</h2>
          <p className="mt-1 text-sm text-slate-400">
            Browse upcoming events to book your first tickets.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => {
            const canCancel =
              booking.status === 'confirmed' && !isEventStarted(booking.eventDateTime);

            return (
              <article
                key={booking.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-lg sm:flex-row sm:items-center"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-lg font-bold text-white">{booking.eventName}</h2>
                    <span className="font-mono text-xs text-slate-400">{booking.eventCode}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide ${
                        booking.status === 'confirmed'
                          ? 'border border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                          : 'border border-slate-600/40 bg-slate-800 text-slate-400'
                      }`}
                    >
                      {booking.status}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="h-4 w-4 text-slate-400" />
                      {booking.venue}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays className="h-4 w-4 text-slate-400" />
                      {formatDateTime(booking.eventDateTime)}
                    </span>
                  </div>

                  <div className="text-xs text-slate-400">
                    Booked on {formatDateTime(booking.bookedAt)} •{' '}
                    <span className="text-slate-200 font-medium">
                      {booking.tickets} ticket{booking.tickets > 1 ? 's' : ''}
                    </span>{' '}
                    • Total:{' '}
                    <span className="text-indigo-300 font-semibold">
                      {formatCurrency(booking.totalPrice)}
                    </span>
                  </div>
                </div>

                {canCancel && (
                  <button
                    type="button"
                    disabled={cancellingId === booking.id}
                    onClick={() => void handleCancel(booking)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-sm font-semibold text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
                  >
                    <XCircle className="h-4 w-4" />
                    {cancellingId === booking.id ? 'Cancelling...' : 'Cancel'}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
