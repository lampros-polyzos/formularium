import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Bug, Heart, Lightbulb, MessageSquare, Send, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { MAX_FEEDBACK, sendFeedback, type FeedbackType } from '../lib/feedbackClient';

const TYPES: { id: FeedbackType; label: string; Icon: typeof Bug }[] = [
    { id: 'bug', label: 'Bug', Icon: Bug },
    { id: 'feature', label: 'Feature', Icon: Lightbulb },
    { id: 'general', label: 'General', Icon: Heart },
];

/**
 * "Quick feedback": a round button at the bottom right that opens a small form (bug, feature or general, and a message). Shown to anyone signed in, demo
 * guests included; the page it was sent from goes with it, so a problem is easier to find.
 */
export default function FeedbackWidget() {
    const { user } = useAuth();
    const { pathname } = useLocation();
    const [open, setOpen] = useState(false);
    const [type, setType] = useState<FeedbackType>('general');
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [sent, setSent] = useState(false);
    const panel = useRef<HTMLDivElement>(null);
    const toggle = useRef<HTMLButtonElement>(null);

    // Escape and a click outside close it, as a popover should
    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); toggle.current?.focus(); } };
        const onClick = (e: MouseEvent) => {
            const target = e.target as Node;
            if (!panel.current?.contains(target) && !toggle.current?.contains(target)) setOpen(false);
        };
        document.addEventListener('keydown', onKey);
        document.addEventListener('mousedown', onClick);
        return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onClick); };
    }, [open]);

    if (!user) return null;

    const submit = async () => {
        setBusy(true);
        setError('');
        try {
            await sendFeedback({ type, message: message.trim(), page: pathname });
            setSent(true);
            setMessage('');
            setType('general');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
        } finally {
            setBusy(false);
        }
    };

    const openPanel = () => { setSent(false); setError(''); setOpen(o => !o); };

    return (
        // A demo guest has a banner along the bottom: on narrow screens the button sits above it
        <div className={`fixed right-4 z-40 flex flex-col items-end gap-3 print:hidden ${user.guest ? 'bottom-28 md:bottom-4' : 'bottom-4'}`}>
            {open && (
                <div ref={panel} role="dialog" aria-label="Quick feedback" className="w-[min(20rem,calc(100vw-2rem))] bg-white border border-gray-200 rounded-2xl shadow-xl p-5">
                    <div className="flex items-start justify-between gap-2">
                        <div>
                            <h2 className="text-lg font-bold text-[#1f382a]">Quick Feedback</h2>
                            <p className="text-sm text-gray-500 mt-0.5">Share your thoughts, report bugs, or suggest features</p>
                        </div>
                        <button type="button" aria-label="Close" onClick={() => setOpen(false)} className="text-gray-400 hover:text-gray-700 p-1 -m-1"><X size={18} /></button>
                    </div>

                    {sent ? (
                        <div role="status" className="mt-5 text-sm text-[#1f382a]">
                            <p className="font-semibold">Thank you! Your feedback was sent.</p>
                            <button type="button" onClick={() => setSent(false)} className="mt-3 text-[#2c4c3b] underline">Send more</button>
                        </div>
                    ) : (
                        <form className="mt-4 space-y-4" onSubmit={e => { e.preventDefault(); void submit(); }}>
                            <fieldset>
                                <legend className="text-sm font-semibold text-gray-800 mb-1.5">Type</legend>
                                <div className="grid grid-cols-3 gap-2">
                                    {TYPES.map(({ id, label, Icon }) => (
                                        <button key={id} type="button" aria-pressed={type === id} onClick={() => setType(id)}
                                            className={`flex items-center justify-center gap-1.5 px-2 py-2 rounded-lg border text-sm transition-colors ${type === id ? 'bg-[#1f382a] border-[#1f382a] text-white' : 'border-gray-200 text-gray-700 hover:bg-gray-50'}`}>
                                            <Icon size={16} aria-hidden="true" /> {label}
                                        </button>
                                    ))}
                                </div>
                            </fieldset>

                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <label htmlFor="feedback-message" className="text-sm font-semibold text-gray-800">Message</label>
                                    <span className="text-xs text-gray-500" aria-live="polite">{message.length}/{MAX_FEEDBACK}</span>
                                </div>
                                <textarea id="feedback-message" autoFocus rows={4} maxLength={MAX_FEEDBACK} value={message} onChange={e => setMessage(e.target.value)}
                                    placeholder="Share your thoughts..." className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm resize-y focus:ring-1 focus:ring-[#2c4c3b] outline-none" />
                            </div>

                            {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

                            <button type="submit" disabled={busy || message.trim().length === 0}
                                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#2c4c3b] text-white text-sm font-medium hover:bg-[#1f382a] transition-colors disabled:bg-gray-400">
                                <Send size={16} aria-hidden="true" /> {busy ? 'Sending…' : 'Send Feedback'}
                            </button>
                        </form>
                    )}
                </div>
            )}

            <button ref={toggle} type="button" onClick={openPanel} aria-expanded={open} aria-label={open ? 'Close feedback' : 'Send feedback'}
                className="w-12 h-12 rounded-full bg-[#1f382a] text-white shadow-lg flex items-center justify-center hover:bg-[#2c4c3b] transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[#2c4c3b]">
                <MessageSquare size={20} aria-hidden="true" />
            </button>
        </div>
    );
}
