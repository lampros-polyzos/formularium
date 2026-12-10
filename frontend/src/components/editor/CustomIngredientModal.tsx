import { useEffect, useState } from 'react';
import { createIngredient, type IngredientRow } from '../../lib/libraryApi';

const FUNCTIONS = ['Active', 'Antioxidant', 'Emollient', 'Emulsifier', 'Humectant', 'Preservative', 'Surfactant', 'Thickener', 'Other'];
const SOLUBILITIES = ['water', 'oil', 'alcohol', 'silicone', 'dispersible'];

const field = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-1 focus:ring-[#2c4c3b] outline-none';

interface Props {
    /** What was typed in the search box, offered as the name */
    initialName: string;
    onClose: () => void;
    /** Called with the saved ingredient, which the editor then adds to the formula */
    onCreated: (ingredient: IngredientRow) => void;
}

/**
 * An ingredient that is not in the library, typed in without leaving the editor. It is saved as a private custom ingredient of this member (a formula line has
 * to point at a saved ingredient), so it is there to find again next time, and is added to the formula straight away.
 */
export default function CustomIngredientModal({ initialName, onClose, onCreated }: Props) {
    const [name, setName] = useState(initialName);
    const [inci, setInci] = useState('');
    const [role, setRole] = useState('Active');
    const [solubility, setSolubility] = useState('water');
    const [min, setMin] = useState('');
    const [max, setMax] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [onClose]);

    const usage = (text: string) => (text.trim() === '' ? null : Number(text));
    const rangeWrong = min.trim() !== '' && max.trim() !== '' && Number(min) > Number(max);

    const submit = async () => {
        setBusy(true);
        setError('');
        try {
            onCreated(await createIngredient({
                trade_name: name.trim(),
                inci_name: inci.trim() || name.trim(),   // a name is enough: the INCI name can be left out for a blend or a house ingredient
                function: role,
                solubility,
                default_min_usage: usage(min),
                default_max_usage: usage(max),
            }));
        } catch (err) {
            setError(err instanceof Error ? err.message : 'The ingredient could not be saved. Please try again.');
            setBusy(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4 print:hidden">
            <div role="dialog" aria-modal="true" aria-label="Add a custom ingredient" className="w-full max-w-md max-h-full overflow-y-auto bg-white rounded-2xl shadow-xl p-6">
                <h2 className="text-lg font-bold text-[#1f382a]">Add a custom ingredient</h2>
                <p className="text-sm text-gray-500 mt-1">Only you can see it. It is added to this formula and kept in your ingredient library.</p>

                <form className="mt-4 space-y-3" onSubmit={e => { e.preventDefault(); void submit(); }}>
                    <label className="block text-sm font-medium text-gray-700">Name
                        <input className={`${field} mt-1`} value={name} maxLength={200} autoFocus required onChange={e => setName(e.target.value)} />
                    </label>
                    <label className="block text-sm font-medium text-gray-700">INCI name <span className="font-normal text-gray-400">(optional)</span>
                        <input className={`${field} mt-1`} value={inci} maxLength={200} onChange={e => setInci(e.target.value)} />
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                        <label className="block text-sm font-medium text-gray-700">Function
                            <select className={`${field} mt-1`} value={role} onChange={e => setRole(e.target.value)}>
                                {FUNCTIONS.map(f => <option key={f} value={f}>{f}</option>)}
                            </select>
                        </label>
                        <label className="block text-sm font-medium text-gray-700">Solubility
                            <select className={`${field} mt-1`} value={solubility} onChange={e => setSolubility(e.target.value)}>
                                {SOLUBILITIES.map(s => <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
                            </select>
                        </label>
                        <label className="block text-sm font-medium text-gray-700">Min usage %
                            <input className={`${field} mt-1`} type="number" min="0" max="100" step="any" value={min} onChange={e => setMin(e.target.value)} />
                        </label>
                        <label className="block text-sm font-medium text-gray-700">Max usage %
                            <input className={`${field} mt-1`} type="number" min="0" max="100" step="any" value={max} onChange={e => setMax(e.target.value)} />
                        </label>
                    </div>
                    <p className="text-xs text-gray-500">Safety checks only know what you enter here. Check the supplier&apos;s data sheet for limits.</p>
                    {rangeWrong && <p role="alert" className="text-sm text-red-700">The minimum is higher than the maximum.</p>}
                    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
                    <div className="flex justify-end gap-2 pt-1">
                        <button type="button" className="px-4 py-2 text-sm text-gray-600" onClick={onClose}>Cancel</button>
                        <button type="submit" disabled={busy || !name.trim() || rangeWrong} className="px-4 py-2 text-sm font-medium rounded-lg bg-[#2c4c3b] text-white hover:bg-[#1f382a] disabled:opacity-50">
                            {busy ? 'Saving…' : 'Add to formula'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
