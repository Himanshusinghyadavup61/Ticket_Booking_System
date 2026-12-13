import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../api/client';
import { AuthProvider } from '../context/AuthContext';
import { EventsPage } from '../pages/EventsPage';
import type { EventItem } from '../types/api';

const futureIso = (days: number) =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
const pastIso = (days: number) =>
  new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

function seedLoggedInUser() {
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
}

describe('EventsPage', () => {
  const sampleEvents: EventItem[] = [
    {
      id: 1,
      eventCode: 'CON-01',
      name: 'Synthwave Night',
      venue: 'Metro Hall',
      category: 'concert',
      dateTime: futureIso(5),
      ticketPrice: 50,
      seatsAvailable: 10,
      createdAt: futureIso(-1),
      updatedAt: futureIso(-1)
    },
    {
      id: 2,
      eventCode: 'SOLD-02',
      name: 'Sold Out Gala',
      venue: 'Royal Opera',
      category: 'theatre',
      dateTime: futureIso(8),
      ticketPrice: 80,
      seatsAvailable: 0,
      createdAt: futureIso(-1),
      updatedAt: futureIso(-1)
    },
    {
      id: 3,
      eventCode: 'PAST-03',
      name: 'Started Expo',
      venue: 'Convention Center',
      category: 'conference',
      dateTime: pastIso(1),
      ticketPrice: 30,
      seatsAvailable: 25,
      createdAt: pastIso(5),
      updatedAt: pastIso(5)
    }
  ];

  beforeEach(() => {
    localStorage.clear();
    seedLoggedInUser();
    vi.restoreAllMocks();
  });

  it('displays events, updates live total price, and disables Book when sold out or started', async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, 'getUpcomingEvents').mockResolvedValue(sampleEvents);
    vi.spyOn(apiClient, 'bookTickets').mockResolvedValueOnce({
      id: 99,
      userId: 1,
      eventId: 1,
      tickets: 3,
      totalPrice: 150,
      bookedAt: new Date().toISOString(),
      status: 'confirmed'
    });

    render(
      <AuthProvider>
        <EventsPage />
      </AuthProvider>
    );

    expect(await screen.findByText('Synthwave Night')).toBeInTheDocument();

    const cards = screen.getAllByRole('article');
    const availableCard = cards[0]!;
    const soldOutCard = cards[1]!;
    const startedCard = cards[2]!;

    expect(within(soldOutCard).getByRole('button', { name: /^book$/i })).toBeDisabled();
    expect(within(startedCard).getByRole('button', { name: /^book$/i })).toBeDisabled();

    const ticketInput = within(availableCard).getByLabelText(/tickets for synthwave night/i);
    await user.clear(ticketInput);
    await user.type(ticketInput, '3');

    expect(within(availableCard).getByText('$150.00')).toBeInTheDocument();

    await user.click(within(availableCard).getByRole('button', { name: /^book$/i }));

    await waitFor(() => {
      expect(apiClient.bookTickets).toHaveBeenCalledWith('user-jwt', 1, 3);
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Booked 3 tickets');
  });

  it('triggers multi-criteria search when filter form is submitted', async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, 'getUpcomingEvents').mockResolvedValue([sampleEvents[0]!]);
    vi.spyOn(apiClient, 'searchEvents').mockResolvedValue([sampleEvents[0]!]);

    render(
      <AuthProvider>
        <EventsPage />
      </AuthProvider>
    );

    await screen.findByText('Synthwave Night');

    await user.type(screen.getByLabelText(/event name/i), 'Synthwave');
    await user.selectOptions(screen.getByLabelText(/category/i), 'concert');
    await user.type(screen.getByLabelText(/max price/i), '75');
    await user.click(screen.getByRole('button', { name: /search events/i }));

    await waitFor(() => {
      expect(apiClient.searchEvents).toHaveBeenCalledWith(
        'user-jwt',
        expect.objectContaining({
          name: 'Synthwave',
          category: 'concert',
          maxPrice: '75'
        })
      );
    });
  });
});
