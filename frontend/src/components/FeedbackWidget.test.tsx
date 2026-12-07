import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import FeedbackWidget from './FeedbackWidget';
import { MAX_FEEDBACK } from '../lib/feedbackClient';
import { ApiError } from '../lib/apiClient';

const mocks = vi.hoisted(() => ({ user: null as null | { id: string }, request: vi.fn() }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock('../lib/apiClient', async (importOriginal) => ({ ...(await importOriginal<typeof import('../lib/apiClient')>()), request: mocks.request }));

const renderAt = (path = '/studio') => render(<MemoryRouter initialEntries={[path]}><FeedbackWidget /></MemoryRouter>);
const openIt = () => fireEvent.click(screen.getByRole('button', { name: 'Send feedback' }));
const type = (text: string) => fireEvent.change(screen.getByLabelText('Message'), { target: { value: text } });
const sendButton = () => screen.getByRole('button', { name: /Send Feedback|Sending/ });

beforeEach(() => {
    mocks.user = { id: 'u1' };
    mocks.request.mockReset().mockResolvedValue(undefined);
});
afterEach(cleanup);

describe('the feedback button', () => {
    it('is not shown to someone who is not signed in', () => {
        mocks.user = null;
        renderAt();
        expect(screen.queryByRole('button', { name: 'Send feedback' })).not.toBeInTheDocument();
    });

    it('opens a form with the three types, General chosen, and an empty message that cannot be sent', () => {
        renderAt();
        openIt();
        expect(screen.getByRole('dialog', { name: 'Quick feedback' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'General' })).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByRole('button', { name: 'Bug' })).toHaveAttribute('aria-pressed', 'false');
        expect(screen.getByText(`0/${MAX_FEEDBACK}`)).toBeInTheDocument();
        expect(sendButton()).toBeDisabled();
        type('   ');
        expect(sendButton()).toBeDisabled();
    });

    it('counts the characters and stops at the limit', () => {
        renderAt();
        openIt();
        type('hello');
        expect(screen.getByText(`5/${MAX_FEEDBACK}`)).toBeInTheDocument();
        expect(screen.getByLabelText('Message')).toHaveAttribute('maxLength', String(MAX_FEEDBACK));
    });

    it('sends the type, the trimmed message and the page, then thanks and empties the form', async () => {
        renderAt('/batches/12');
        openIt();
        fireEvent.click(screen.getByRole('button', { name: 'Bug' }));
        type('  Saving fails offline  ');
        fireEvent.click(sendButton());

        await waitFor(() => expect(mocks.request).toHaveBeenCalledWith('/api/v1/feedback', { method: 'POST', body: { type: 'bug', message: 'Saving fails offline', page: '/batches/12' } }));
        expect(await screen.findByRole('status')).toHaveTextContent('Thank you! Your feedback was sent.');
        fireEvent.click(screen.getByRole('button', { name: 'Send more' }));
        expect(screen.getByLabelText('Message')).toHaveValue('');
        expect(screen.getByRole('button', { name: 'General' })).toHaveAttribute('aria-pressed', 'true');
    });

    it('shows the server\'s message and keeps what was typed when it is refused', async () => {
        mocks.request.mockRejectedValue(new ApiError(429, 'too_many_requests', 'Please wait a little before sending more.'));
        renderAt();
        openIt();
        type('another idea');
        fireEvent.click(sendButton());
        expect(await screen.findByRole('alert')).toHaveTextContent('Please wait a little before sending more.');
        expect(screen.getByLabelText('Message')).toHaveValue('another idea');
    });

    it('closes with Escape, with the close button, and with a click outside', () => {
        renderAt();
        openIt();
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        openIt();
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        openIt();
        fireEvent.mouseDown(document.body);
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
});
