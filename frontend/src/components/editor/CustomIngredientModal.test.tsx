import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CustomIngredientModal from './CustomIngredientModal';
import IngredientSearch from './IngredientSearch';
import { ApiError } from '../../lib/apiClient';

const mocks = vi.hoisted(() => ({ createIngredient: vi.fn() }));
vi.mock('../../lib/libraryApi', () => ({ createIngredient: mocks.createIngredient }));

const onClose = vi.fn();
const onCreated = vi.fn();
const set = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const add = () => screen.getByRole('button', { name: /Add to formula|Saving/ });

beforeEach(() => {
    mocks.createIngredient.mockReset().mockResolvedValue({ id: 'new1', trade_name: 'My blend' });
    onClose.mockReset();
    onCreated.mockReset();
});
afterEach(cleanup);

describe('adding a custom ingredient from the editor', () => {
    const open = (name = '') => render(<CustomIngredientModal initialName={name} onClose={onClose} onCreated={onCreated} />);

    it('starts with what was searched for, and needs a name', () => {
        open('rose water');
        expect(screen.getByLabelText(/^Name/)).toHaveValue('rose water');
        set(/^Name/, '   ');
        expect(add()).toBeDisabled();
    });

    it('saves it, using the name as INCI name when none is given, and hands it to the editor', async () => {
        open();
        set(/^Name/, ' My blend ');
        set(/Solubility/, 'oil');
        set(/Max usage/, '3');
        fireEvent.click(add());

        await waitFor(() => expect(onCreated).toHaveBeenCalledWith({ id: 'new1', trade_name: 'My blend' }));
        expect(mocks.createIngredient).toHaveBeenCalledWith({
            trade_name: 'My blend', inci_name: 'My blend', function: 'Active', solubility: 'oil', default_min_usage: null, default_max_usage: 3,
        });
    });

    it('keeps the INCI name when one is typed', async () => {
        open('Rose water');
        set(/INCI/, 'Rosa Damascena Flower Water');
        fireEvent.click(add());
        await waitFor(() => expect(mocks.createIngredient).toHaveBeenCalledWith(expect.objectContaining({ inci_name: 'Rosa Damascena Flower Water' })));
    });

    it('refuses a minimum above the maximum', () => {
        open('X');
        set(/Min usage/, '5');
        set(/Max usage/, '2');
        expect(screen.getByRole('alert')).toHaveTextContent('The minimum is higher than the maximum.');
        expect(add()).toBeDisabled();
    });

    it('shows the server\'s message and stays open when it cannot be saved', async () => {
        mocks.createIngredient.mockRejectedValue(new ApiError(409, 'ingredient_exists', 'An ingredient with this INCI name is already in the library.'));
        open('Glycerin');
        fireEvent.click(add());
        expect(await screen.findByRole('alert')).toHaveTextContent('already in the library');
        expect(onCreated).not.toHaveBeenCalled();
        expect(add()).toBeEnabled();
    });

    it('closes with Escape and with Cancel', () => {
        open('X');
        fireEvent.keyDown(document, { key: 'Escape' });
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        expect(onClose).toHaveBeenCalledTimes(2);
    });
});

describe('the search box offers a custom ingredient', () => {
    const search = (term: string, onCreate = vi.fn()) => {
        render(<IngredientSearch searchTerm={term} onSearchTermChange={() => {}} isSearching={false} results={[]} onAdd={() => {}} onCreate={onCreate} />);
        return onCreate;
    };

    it('with a button beside it, even before anything is typed', () => {
        const onCreate = search('');
        fireEvent.click(screen.getByRole('button', { name: 'Custom ingredient' }));
        expect(onCreate).toHaveBeenCalledWith('');
    });

    it('and as the last line of the list, with the typed name, also when nothing matches', () => {
        const onCreate = search('  house blend ');
        fireEvent.click(screen.getByRole('button', { name: /Add “house blend” as a custom ingredient/ }));
        expect(onCreate).toHaveBeenCalledWith('house blend');
    });
});
