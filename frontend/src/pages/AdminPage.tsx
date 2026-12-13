import { Pencil, Plus, PlusCircle, ShieldAlert, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiClient } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { EventItem, EventPayload } from '../types/api';
import { formatCurrency, formatDateTime, toDateTimeLocalValue } from '../utils/format';

interface EventFormState {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: string;
  seatsAvailable: string;
}

const EMPTY_FORM: EventFormState = {
  eventCode: '',
  name: '',
  venue: '',
  category: 'concert',
  dateTime: '',
  ticketPrice: '',
  seatsAvailable: ''
};

export function AdminPage() {
  const { token, isAdmin } = useAuth();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<EventFormState>(EMPTY_FORM);
  const [seatAdditions, setSeatAdditions] = useState<Record<number, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadEvents = useCallback(async () => {
    if (!token || !isAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const list = await apiClient.searchEvents(token, {});
      setEvents(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load events');
    } finally {
      setLoading(false);
    }
  }, [token, isAdmin]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  if (!isAdmin) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 text-center">
        <ShieldAlert className="mx-auto h-12 w-12 text-amber-400" />
        <h1 className="mt-4 text-2xl font-bold text-white">Admin Access Required</h1>
        <p className="mt-2 text-sm text-slate-400">
          You must sign in with an administrator account to manage events and seat allocations.
        </p>
      </main>
    );
  }

  const startEdit = (event: EventItem) => {
    setEditingId(event.id);
    setForm({
      eventCode: event.eventCode,
      name: event.name,
      venue: event.venue,
      category: event.category,
      dateTime: toDateTimeLocalValue(event.dateTime),
      ticketPrice: String(event.ticketPrice),
      seatsAvailable: String(event.seatsAvailable)
    });
    setError(null);
    setFeedback(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSubmitting(true);
    setError(null);
    setFeedback(null);

    try {
      const payload: EventPayload = {
        eventCode: form.eventCode.trim(),
        name: form.name.trim(),
        venue: form.venue.trim(),
        category: form.category.trim(),
        dateTime: new Date(form.dateTime).toISOString(),
        ticketPrice: Number(form.ticketPrice),
        seatsAvailable: Number.parseInt(form.seatsAvailable, 10)
      };

      if (editingId !== null) {
        await apiClient.updateEvent(token, editingId, payload);
        setFeedback(`Updated event "${payload.name}".`);
        setEditingId(null);
      } else {
        await apiClient.createEvent(token, payload);
        setFeedback(`Created event "${payload.name}".`);
      }

      setForm(EMPTY_FORM);
      await loadEvents();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save event');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (event: EventItem) => {
    if (!token) return;
    setError(null);
    setFeedback(null);
    try {
      await apiClient.deleteEvent(token, event.id);
      if (editingId === event.id) {
        cancelEdit();
      }
      setFeedback(`Deleted event "${event.name}".`);
      await loadEvents();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete event');
    }
  };

  const handleAddSeats = async (event: EventItem) => {
    if (!token) return;
    const raw = seatAdditions[event.id] ?? '';
    const seats = Number.parseInt(raw, 10);
    if (!Number.isInteger(seats) || seats < 1) {
      setError('Please enter a whole number of at least 1 seat to add.');
      return;
    }

    setError(null);
    setFeedback(null);
    try {
      const updated = await apiClient.addSeats(token, event.id, seats);
      setSeatAdditions((prev) => ({ ...prev, [event.id]: '' }));
      setFeedback(
        `Added ${seats} seats to "${updated.name}" (now ${updated.seatsAvailable} available).`
      );
      await loadEvents();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add seats');
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-white">Admin Console</h1>
        <p className="mt-1 text-sm text-slate-400">
          Create new events, update details, remove listings, and allocate additional seats.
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

      <section className="mb-10 rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-lg">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">
            {editingId !== null ? 'Edit Event' : 'Create New Event'}
          </h2>
          {editingId !== null && (
            <button
              type="button"
              onClick={cancelEdit}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
            >
              <X className="h-3.5 w-3.5" />
              Cancel Edit
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="admin-event-code" className="mb-1 block text-xs font-medium text-slate-400">
              Event Code
            </label>
            <input
              id="admin-event-code"
              type="text"
              required
              value={form.eventCode}
              onChange={(e) => setForm((f) => ({ ...f, eventCode: e.target.value }))}
              placeholder="CON-2027-05"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="admin-event-name" className="mb-1 block text-xs font-medium text-slate-400">
              Event Name
            </label>
            <input
              id="admin-event-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Electric Horizons"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="admin-event-venue" className="mb-1 block text-xs font-medium text-slate-400">
              Venue
            </label>
            <input
              id="admin-event-venue"
              type="text"
              required
              value={form.venue}
              onChange={(e) => setForm((f) => ({ ...f, venue: e.target.value }))}
              placeholder="Skyline Arena"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="admin-event-category" className="mb-1 block text-xs font-medium text-slate-400">
              Category
            </label>
            <select
              id="admin-event-category"
              value={form.category}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
            >
              <option value="concert">Concert</option>
              <option value="conference">Conference</option>
              <option value="sports">Sports</option>
              <option value="theatre">Theatre</option>
            </select>
          </div>

          <div>
            <label htmlFor="admin-event-datetime" className="mb-1 block text-xs font-medium text-slate-400">
              Date & Time
            </label>
            <input
              id="admin-event-datetime"
              type="datetime-local"
              required
              value={form.dateTime}
              onChange={(e) => setForm((f) => ({ ...f, dateTime: e.target.value }))}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="admin-event-price" className="mb-1 block text-xs font-medium text-slate-400">
              Ticket Price ($)
            </label>
            <input
              id="admin-event-price"
              type="number"
              required
              min={0}
              step="0.01"
              value={form.ticketPrice}
              onChange={(e) => setForm((f) => ({ ...f, ticketPrice: e.target.value }))}
              placeholder="75.00"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="admin-event-seats" className="mb-1 block text-xs font-medium text-slate-400">
              Seats Available
            </label>
            <input
              id="admin-event-seats"
              type="number"
              required
              min={0}
              step={1}
              value={form.seatsAvailable}
              onChange={(e) => setForm((f) => ({ ...f, seatsAvailable: e.target.value }))}
              placeholder="150"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-60"
            >
              <PlusCircle className="h-4 w-4" />
              {submitting
                ? 'Saving...'
                : editingId !== null
                  ? 'Update Event'
                  : 'Create Event'}
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 shadow-lg overflow-hidden">
        <div className="border-b border-slate-800 px-6 py-4">
          <h2 className="text-lg font-semibold text-white">Manage Events ({events.length})</h2>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-400">Loading events...</div>
        ) : events.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">No events in catalog yet.</div>
        ) : (
          <div className="divide-y divide-slate-800">
            {events.map((event) => (
              <div
                key={event.id}
                className="flex flex-col gap-4 px-6 py-4 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-indigo-300">{event.eventCode}</span>
                    <span className="font-semibold text-white">{event.name}</span>
                    <span className="rounded-full bg-slate-800 px-2 py-0.5 text-xs uppercase text-slate-300">
                      {event.category}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400">
                    {event.venue} • {formatDateTime(event.dateTime)} •{' '}
                    <span className="text-slate-200">{formatCurrency(event.ticketPrice)}</span> •{' '}
                    <span className="text-slate-200">{event.seatsAvailable} seats left</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={1}
                      step={1}
                      aria-label={`Add seats for ${event.name}`}
                      placeholder="Seats"
                      value={seatAdditions[event.id] ?? ''}
                      onChange={(e) =>
                        setSeatAdditions((prev) => ({ ...prev, [event.id]: e.target.value }))
                      }
                      className="w-20 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void handleAddSeats(event)}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Seats
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => startEdit(event)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleDelete(event)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
