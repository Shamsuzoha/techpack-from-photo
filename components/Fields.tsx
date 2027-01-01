'use client';
// Small form parts shared by every section of the editor.
import { useEffect, useId, useRef, useState } from 'react';
import type { InputHTMLAttributes, ReactNode } from 'react';
import type { Unit } from '@/lib/types';
import { format, parse, store } from '@/lib/units';

type Native = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>;

export function Field({ label, help, full, optional, children }: { label: string; help?: ReactNode; full?: boolean; optional?: boolean; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className={full ? 'full' : undefined}>
      <label htmlFor={id}>{label}{optional ? <span className="opt"> (optional)</span> : null}</label>
      {children(id)}
      {help ? <p className="help">{help}</p> : null}
    </div>
  );
}

export function TextInput({ value, onChange, ...rest }: { value: string; onChange: (value: string) => void } & Native) {
  return <input type="text" value={value} onChange={(e) => onChange(e.target.value)} {...rest} />;
}

export function TextArea({ value, onChange, rows = 2, ...rest }: { value: string; onChange: (value: string) => void; rows?: number; id?: string; placeholder?: string; 'aria-label'?: string; maxLength?: number }) {
  return <textarea rows={rows} value={value} onChange={(e) => onChange(e.target.value)} {...rest} />;
}

/** Keeps what is being typed until the field is left, so "12." or "3/" are not wiped mid-keystroke. */
function useDraft(shown: string) {
  const [text, setText] = useState(shown);
  const focused = useRef(false);
  useEffect(() => { if (!focused.current) setText(shown); }, [shown]);
  return {
    text,
    setText,
    handlers: {
      onFocus: () => { focused.current = true; },
      onBlur: () => { focused.current = false; setText(shown); },
    },
  };
}

export function NumberInput({ value, onChange, whole, ...rest }: { value: number | null; onChange: (value: number | null) => void; whole?: boolean } & Native) {
  const draft = useDraft(value === null ? '' : String(value));
  return (
    <input
      type="text"
      inputMode={whole ? 'numeric' : 'decimal'}
      value={draft.text}
      {...draft.handlers}
      onChange={(e) => {
        draft.setText(e.target.value);
        const t = e.target.value.trim().replace(',', '.');
        if (t === '') return onChange(null);
        const n = Number(t);
        if (Number.isFinite(n) && n >= 0) onChange(whole ? Math.floor(n) : n);
      }}
      {...rest}
    />
  );
}

/** A length, typed and shown in the person's unit and handed back in centimetres. */
export function LengthInput({ cm, unit, onChange, ...rest }: { cm: number | null; unit: Unit; onChange: (cm: number | null) => void } & Native) {
  const draft = useDraft(format(cm, unit));
  return (
    <input
      type="text"
      inputMode="decimal"
      value={draft.text}
      {...draft.handlers}
      onChange={(e) => {
        draft.setText(e.target.value);
        if (e.target.value.trim() === '') return onChange(null);
        const n = parse(e.target.value);
        if (n !== null && n >= 0) onChange(store(n, unit));
      }}
      {...rest}
    />
  );
}

export function Select<T extends string>({ value, onChange, options, ...rest }: { value: T; onChange: (value: T) => void; options: readonly (readonly [T, string])[]; id?: string; 'aria-label'?: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as T)} {...rest}>
      {options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
    </select>
  );
}

export interface Column<R> { head: string; cell: (row: R, index: number) => ReactNode; cls?: string }

/** An editable table: one row per thing, a button to add a row, a button on each row to take it away. */
export function Rows<R extends { id: string }>({ caption, columns, rows, onRemove, onAdd, addLabel, foot, lead, cards, after }: {
  caption: string;
  columns: Column<R>[];
  rows: R[];
  onRemove?: (id: string) => void;
  onAdd?: () => void;
  addLabel?: string;
  foot?: ReactNode;
  lead?: ReactNode; // rows that come first and cannot be changed here
  cards?: boolean; // on a phone, show each row as a card instead of scrolling sideways
  after?: ReactNode; // shown beside the add button
}) {
  return (
    <>
      <div className={`table edit${cards ? ' cards' : ''}`}>
        <table>
          <caption className="vh">{caption}</caption>
          <thead>
            <tr>
              {columns.map((c) => <th key={c.head} scope="col" className={c.cls}>{c.head}</th>)}
              {onRemove ? <th scope="col" className="x"><span className="vh">Remove</span></th> : null}
            </tr>
          </thead>
          <tbody>
            {lead}
            {rows.map((row, i) => (
              <tr key={row.id}>
                {columns.map((c) => <td key={c.head} data-label={c.head} className={c.cls}>{c.cell(row, i)}</td>)}
                {onRemove ? <td className="x"><button type="button" className="icon" onClick={() => onRemove(row.id)} aria-label={`Remove row ${i + 1}`} title="Remove this row">×</button></td> : null}
              </tr>
            ))}
            {rows.length === 0 && !lead ? <tr><td colSpan={columns.length + (onRemove ? 1 : 0)} className="dim">Nothing here yet.</td></tr> : null}
          </tbody>
          {foot ? <tfoot>{foot}</tfoot> : null}
        </table>
      </div>
      <div className="under">
        {onAdd ? <button type="button" className="add" onClick={onAdd}>+ {addLabel ?? 'Add a row'}</button> : null}
        {after}
      </div>
    </>
  );
}
