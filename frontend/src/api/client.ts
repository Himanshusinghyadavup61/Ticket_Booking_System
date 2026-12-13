import type {
  AuthResponse,
  Booking,
  BookingWithEvent,
  EventItem,
  EventPayload,
  EventSearchFilters
} from '../types/api';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

const API_BASE = '/api';

async function request<T>(
  path: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      data?.error?.message ?? `Request failed with status ${response.status}`;
    const code = data?.error?.code ?? 'API_ERROR';
    throw new ApiClientError(message, response.status, code);
  }

  return data as T;
}

export const apiClient = {
  login(email: string, password: string): Promise<AuthResponse> {
    return request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: { email, password }
    });
  },

  register(name: string, email: string, password: string): Promise<AuthResponse> {
    return request<AuthResponse>('/auth/register', {
      method: 'POST',
      body: { name, email, password }
    });
  },

  async getUpcomingEvents(token: string): Promise<EventItem[]> {
    const data = await request<{ events: EventItem[] }>('/events', { token });
    return data.events;
  },

  async searchEvents(token: string, filters: EventSearchFilters): Promise<EventItem[]> {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value.trim() !== '') {
        params.set(key, value.trim());
      }
    }
    const query = params.toString();
    const path = query ? `/events/search?${query}` : '/events/search';
    const data = await request<{ events: EventItem[] }>(path, { token });
    return data.events;
  },

  async createEvent(token: string, payload: EventPayload): Promise<EventItem> {
    const data = await request<{ event: EventItem }>('/events', {
      method: 'POST',
      token,
      body: payload
    });
    return data.event;
  },

  async updateEvent(
    token: string,
    id: number,
    payload: Partial<EventPayload>
  ): Promise<EventItem> {
    const data = await request<{ event: EventItem }>(`/events/${id}`, {
      method: 'PUT',
      token,
      body: payload
    });
    return data.event;
  },

  async deleteEvent(token: string, id: number): Promise<void> {
    await request<{ message: string }>(`/events/${id}`, {
      method: 'DELETE',
      token
    });
  },

  async addSeats(token: string, id: number, seats: number): Promise<EventItem> {
    const data = await request<{ event: EventItem }>(`/events/${id}/add-seats`, {
      method: 'POST',
      token,
      body: { seats }
    });
    return data.event;
  },

  async bookTickets(token: string, eventId: number, tickets: number): Promise<Booking> {
    const data = await request<{ booking: Booking }>(`/events/${eventId}/book`, {
      method: 'POST',
      token,
      body: { tickets }
    });
    return data.booking;
  },

  async getMyBookings(token: string): Promise<BookingWithEvent[]> {
    const data = await request<{ bookings: BookingWithEvent[] }>('/bookings/me', { token });
    return data.bookings;
  },

  async cancelBooking(token: string, bookingId: number): Promise<Booking> {
    const data = await request<{ booking: Booking }>(`/bookings/${bookingId}/cancel`, {
      method: 'POST',
      token
    });
    return data.booking;
  }
};
