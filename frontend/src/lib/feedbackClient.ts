import { request } from './apiClient';

export const MAX_FEEDBACK = 5000;

export type FeedbackType = 'bug' | 'feature' | 'general';

/** Sends feedback to the operators' inbox, through the same mail service and sender as the account emails. */
export const sendFeedback = (input: { type: FeedbackType; message: string; page: string }) =>
    request<void>('/api/v1/feedback', { method: 'POST', body: input });
