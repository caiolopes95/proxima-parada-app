import { useId } from 'react';
export function QuantityControl({ value, onChange, disabled, max, label = 'Quantidade' }) {
  const id = useId();
  const numeric = Number(value);
  return <div className="quantity-field"><label htmlFor={id}>{label}</label>
    <div className="quantity-control">
      <button type="button" disabled={disabled || numeric <= 1 || !Number.isInteger(numeric)} aria-label={`Diminuir ${label.toLowerCase()}`}
        onClick={() => onChange(String(numeric - 1))}>−</button>
      <input id={id} type="number" inputMode="numeric" min="1" max={max} step="1" value={value} disabled={disabled}
        onChange={event => onChange(event.target.value)} />
      <button type="button" disabled={disabled || !Number.isInteger(numeric) || numeric >= (max ?? 2147483647)}
        aria-label={`Aumentar ${label.toLowerCase()}`} onClick={() => onChange(String(numeric + 1))}>+</button>
    </div>
  </div>;
}
