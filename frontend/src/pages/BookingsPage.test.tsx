import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../api/client';
import { AuthProvider } from '../context/AuthContext';
import { BookingsPage } from '../pages/BookingsPage';
import type { BookingWithEvent } from '../types/api';

const futureIso = (days: number) =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
const pastIso = (days: number) =>
  new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

describe('BookingsPage', () => {
  beforeEach(() => {
    localStorage.setItem(
      'stagepass_auth',
      JSON.stringify({
        token: 'user-jwt',
        user: {
          id: 1,
          name: 'Alex',
          email: 'alex@example.com',
          role: 'user',
          createdAt: new Date().toISOString()
        }
      })
    );
    vi.restoreAllMocks();
  });

  it('shows Cancel button only on confirmed upcoming bookings and cancels on click', async () => {
    const user = userEvent.setup();
    const bookings: BookingWithEvent[] = [
      {
        id: 10,
        userId: 1,
        eventId: 1,
        tickets: 2,
        totalPrice: 120,
        bookedAt: pastIso(1),
        status: 'confirmed',
        eventCode: 'UP-01',
        eventName: 'Upcoming Symphony',
        venue: 'Grand Hall',
        category: 'concert',
        eventDateTime: futureIso(4),
        ticketPrice: 60
      },
      {
        id: 11,
        userId: 1,
        eventId: 2,
        tickets: 1,
        totalPrice: 40,
        bookedAt: pastIso(2),
        status: 'cancelled',
        eventCode: 'CAN-02',
        eventName: 'Cancelled Show',
        venue: 'Club B',
        category: 'theatre',
        eventDateTime: futureIso(6),
        ticketPrice: 40
      },
      {
        id: 12,
        userId: 1,
        eventId: 3,
        tickets: 1,
        totalPrice: 50,
        bookedAt: pastIso(5),
        status: 'confirmed',
        eventCode: 'OLD-03',
        eventName: 'Past Conference',
        venue: 'Tech Center',
        category: 'conference',
        eventDateTime: pastIso(1),
        ticketPrice: 50
      }
    ];

    vi.spyOn(apiClient, 'getMyBookings').mockResolvedValue(bookings);
    vi.spyOn(apiClient, 'cancelBooking').mockResolvedValueOnce({
      ...bookings[0]!,
      status: 'cancelled'
    });

    render(
      <AuthProvider>
        <BookingsPage />
      </AuthProvider>
    );

    expect(await screen.findByText('Upcoming Symphony')).toBeInTheDocument();

    const cards = screen.getAllByRole('article');
    expect(within(cards[0]!).getByRole('button', { name: /cancel/i })).toBeInTheDocument();
    expect(within(cards[1]!).queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();
    expect(within(cards[2]!).queryByRole('button', { name: /cancel/i })).not.toBeInTheDocument();

    await user.click(within(cards[0]!).getByRole('button', { name: /cancel/i }));

    await waitFor(() => {
      expect(apiClient.cancelBooking).toHaveBeenCalledWith('user-jwt', 10);
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Cancelled booking');
  });
});
