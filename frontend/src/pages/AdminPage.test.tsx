import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../api/client';
import { AuthProvider } from '../context/AuthContext';
import { AdminPage } from '../pages/AdminPage';
import type { EventItem } from '../types/api';

const futureIso = (days: number) =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

describe('AdminPage', () => {
  const existingEvent: EventItem = {
    id: 7,
    eventCode: 'ADM-01',
    name: 'DevCon Live',
    venue: 'Hall A',
    category: 'conference',
    dateTime: futureIso(10),
    ticketPrice: 100,
    seatsAvailable: 50,
    createdAt: futureIso(-1),
    updatedAt: futureIso(-1)
  };

  beforeEach(() => {
    localStorage.setItem(
      'stagepass_auth',
      JSON.stringify({
        token: 'admin-jwt',
        user: {
          id: 99,
          name: 'Admin User',
          email: 'admin@stagepass.dev',
          role: 'admin',
          createdAt: new Date().toISOString()
        }
      })
    );
    vi.restoreAllMocks();
  });

  it('creates an event, updates an event, adds seats, and deletes an event', async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, 'searchEvents').mockResolvedValue([existingEvent]);
    vi.spyOn(apiClient, 'createEvent').mockResolvedValueOnce({
      ...existingEvent,
      id: 8,
      eventCode: 'NEW-08',
      name: 'New Concert'
    });
    vi.spyOn(apiClient, 'addSeats').mockResolvedValueOnce({
      ...existingEvent,
      seatsAvailable: 75
    });
    vi.spyOn(apiClient, 'updateEvent').mockResolvedValueOnce({
      ...existingEvent,
      name: 'DevCon Updated'
    });
    vi.spyOn(apiClient, 'deleteEvent').mockResolvedValueOnce();

    render(
      <AuthProvider>
        <AdminPage />
      </AuthProvider>
    );

    expect(await screen.findByText('DevCon Live')).toBeInTheDocument();

    // Create new event
    await user.type(screen.getByLabelText(/event code/i), 'NEW-08');
    await user.type(screen.getByLabelText(/event name/i), 'New Concert');
    await user.type(screen.getByLabelText(/venue/i), 'Arena Z');
    await user.type(screen.getByLabelText(/date & time/i), '2027-07-15T19:00');
    await user.type(screen.getByLabelText(/ticket price/i), '55');
    await user.type(screen.getByLabelText(/seats available/i), '120');
    await user.click(screen.getByRole('button', { name: /create event/i }));

    await waitFor(() => {
      expect(apiClient.createEvent).toHaveBeenCalledWith(
        'admin-jwt',
        expect.objectContaining({
          eventCode: 'NEW-08',
          name: 'New Concert',
          venue: 'Arena Z',
          ticketPrice: 55,
          seatsAvailable: 120
        })
      );
    });

    // Add seats
    await user.type(screen.getByLabelText(/add seats for devcon live/i), '25');
    await user.click(screen.getByRole('button', { name: /add seats/i }));
    await waitFor(() => {
      expect(apiClient.addSeats).toHaveBeenCalledWith('admin-jwt', 7, 25);
    });

    // Edit event
    await user.click(screen.getByRole('button', { name: /^edit$/i }));
    const nameInput = screen.getByLabelText(/event name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'DevCon Updated');
    await user.click(screen.getByRole('button', { name: /update event/i }));

    await waitFor(() => {
      expect(apiClient.updateEvent).toHaveBeenCalledWith(
        'admin-jwt',
        7,
        expect.objectContaining({ name: 'DevCon Updated' })
      );
    });

    // Delete event
    await user.click(screen.getByRole('button', { name: /^delete$/i }));
    await waitFor(() => {
      expect(apiClient.deleteEvent).toHaveBeenCalledWith('admin-jwt', 7);
    });
  });
});
