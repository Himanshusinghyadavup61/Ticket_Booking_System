import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../api/client';
import { AuthProvider } from '../context/AuthContext';
import { AuthPage } from '../pages/AuthPage';

describe('AuthPage', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('submits login credentials and surfaces API errors on failure', async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, 'login').mockRejectedValueOnce(new Error('Invalid email or password'));

    render(
      <AuthProvider>
        <AuthPage />
      </AuthProvider>
    );

    await user.type(screen.getByLabelText(/email address/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/password/i), 'WrongPass123');
    await user.click(screen.getByRole('button', { name: /^sign in$/i, hidden: false }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    expect(apiClient.login).toHaveBeenCalledWith('alice@example.com', 'WrongPass123');
  });

  it('switches to registration mode and registers a new account', async () => {
    const user = userEvent.setup();
    vi.spyOn(apiClient, 'register').mockResolvedValueOnce({
      user: {
        id: 1,
        name: 'Jane Doe',
        email: 'jane@example.com',
        role: 'user',
        createdAt: new Date().toISOString()
      },
      token: 'jwt-token-123'
    });

    render(
      <AuthProvider>
        <AuthPage />
      </AuthProvider>
    );

    await user.click(screen.getByRole('tab', { name: /create account/i }));

    await user.type(screen.getByLabelText(/full name/i), 'Jane Doe');
    await user.type(screen.getByLabelText(/email address/i), 'jane@example.com');
    await user.type(screen.getByLabelText(/password/i), 'StrongPass123');

    await user.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => {
      expect(apiClient.register).toHaveBeenCalledWith(
        'Jane Doe',
        'jane@example.com',
        'StrongPass123'
      );
    });
  });
});
