import { ReactNode, useId, useRef, useState } from 'react';

/** Building blocks for the editor inspector. Every template composes its panel from these. */

export function InspectorSection({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="ed-section">
      <header>
        <h3>{title}</h3>
        {aside}
      </header>
      {children}
    </section>
  );
}

function Field({ label, hint, htmlFor, children }: { label: string; hint?: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="ed-field">
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && <small>{hint}</small>}
    </div>
  );
}

export function TextField({
  label,
  hint,
  value,
  onChange,
  placeholder,
  maxLength = 140,
  multiline = false,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  multiline?: boolean;
}) {
  const id = useId();
  return (
    <Field label={label} hint={hint} htmlFor={id}>
      <div className="ed-input-wrap">
        {multiline ? (
          <textarea id={id} value={value} maxLength={maxLength} rows={3} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
        ) : (
          <input id={id} value={value} maxLength={maxLength} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
        )}
        <span className="ed-count">
          {value.length}/{maxLength}
        </span>
      </div>
    </Field>
  );
}

export type Option<T extends string> = { value: T; label: string; swatch?: string };

export function ChoiceField<T extends string>({
  label,
  hint,
  value,
  options,
  onChange,
  variant = 'segmented',
}: {
  label: string;
  hint?: string;
  value: T;
  options: Option<T>[];
  onChange: (value: T) => void;
  variant?: 'segmented' | 'chips';
}) {
  return (
    <Field label={label} hint={hint}>
      <div className={variant === 'chips' ? 'ed-chips' : 'ed-segmented'} role="group" aria-label={label}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            className={value === option.value ? 'active' : ''}
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
          >
            {option.swatch && <i style={{ background: option.swatch }} />}
            {option.label}
          </button>
        ))}
      </div>
    </Field>
  );
}

export function SelectField<T extends string>({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string;
  hint?: string;
  value: T;
  options: Option<T>[];
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <Field label={label} hint={hint} htmlFor={id}>
      <select id={id} className="ed-select" value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function ToggleField({
  label,
  toggles,
}: {
  label: string;
  toggles: Array<{ label: string; on: boolean; onChange: (on: boolean) => void }>;
}) {
  return (
    <Field label={label}>
      <div className="ed-toggles">
        {toggles.map((toggle) => (
          <button
            key={toggle.label}
            type="button"
            role="switch"
            aria-checked={toggle.on}
            className={toggle.on ? 'on' : ''}
            onClick={() => toggle.onChange(!toggle.on)}
          >
            <span className="ed-switch" aria-hidden />
            {toggle.label}
          </button>
        ))}
      </div>
    </Field>
  );
}

export function MediaField({
  label,
  hint,
  accept,
  previewUrl,
  previewKind = 'image',
  fileName,
  busy = false,
  onFile,
  onClear,
  round = false,
}: {
  label: string;
  hint?: string;
  accept: string;
  previewUrl?: string | null;
  previewKind?: 'image' | 'video';
  fileName?: string;
  busy?: boolean;
  onFile: (file: File) => void;
  onClear?: () => void;
  round?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const pick = (file?: File | null) => {
    if (file) onFile(file);
  };
  return (
    <Field label={label} hint={hint}>
      <div
        className={`ed-media ${previewUrl ? 'has-media' : ''}`}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          pick(e.dataTransfer.files?.[0]);
        }}
      >
        <div className={`ed-media-thumb ${round ? 'round' : ''}`}>
          {previewUrl ? (
            previewKind === 'video' ? <video src={previewUrl} muted playsInline /> : <img src={previewUrl} alt="" />
          ) : (
            <span aria-hidden>+</span>
          )}
        </div>
        <div className="ed-media-copy">
          <strong>{busy ? 'Preparing…' : fileName || (previewUrl ? 'Current media' : 'Drop a file or browse')}</strong>
          <div className="ed-media-actions">
            <button type="button" className="hf-btn" disabled={busy} onClick={() => inputRef.current?.click()}>
              {previewUrl ? 'Replace' : 'Upload'}
            </button>
            {previewUrl && onClear && (
              <button type="button" className="ed-link" onClick={onClear}>
                Remove
              </button>
            )}
          </div>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          hidden
          onChange={(e) => {
            pick(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
    </Field>
  );
}

export function RangeField({
  label,
  hint,
  value,
  min,
  max,
  step = 0.01,
  format = (v) => v.toFixed(2),
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format?: (value: number) => string;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <Field label={label} hint={hint} htmlFor={id}>
      <div className="ed-range">
        <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
        <output htmlFor={id}>{format(value)}</output>
      </div>
    </Field>
  );
}

/** Shows the photo; click or drag on it to set a point (0–1 across and down). */
export function PointPicker({
  label,
  hint,
  imageUrl,
  point,
  ring,
  onChange,
}: {
  label: string;
  hint?: string;
  imageUrl: string;
  point: { x: number; y: number };
  /** Ring radius as a share of the image's short side, to preview a circle. */
  ring?: number;
  onChange: (point: { x: number; y: number }) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [ratio, setRatio] = useState(4 / 3);
  const set = (clientX: number, clientY: number) => {
    const box = boxRef.current?.getBoundingClientRect();
    if (!box) return;
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    onChange({ x: clamp((clientX - box.left) / box.width), y: clamp((clientY - box.top) / box.height) });
  };
  return (
    <Field label={label} hint={hint}>
      <div
        ref={boxRef}
        className="ed-picker"
        style={{ aspectRatio: String(ratio) }}
        role="slider"
        aria-label={label}
        aria-valuetext={`${Math.round(point.x * 100)}% across, ${Math.round(point.y * 100)}% down`}
        tabIndex={0}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          set(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (e.buttons) set(e.clientX, e.clientY);
        }}
        onKeyDown={(e) => {
          const d = e.shiftKey ? 0.1 : 0.02;
          const move = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
          if (!move) return;
          e.preventDefault();
          onChange({ x: Math.min(1, Math.max(0, point.x + move[0])), y: Math.min(1, Math.max(0, point.y + move[1])) });
        }}
      >
        <img
          src={imageUrl}
          alt=""
          draggable={false}
          onLoad={(e) => {
            const img = e.currentTarget;
            if (img.naturalWidth && img.naturalHeight) setRatio(Math.min(2.4, Math.max(0.6, img.naturalWidth / img.naturalHeight)));
          }}
        />
        <span
          className={ring ? 'ed-picker-ring' : 'ed-picker-dot'}
          style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%`, ...(ring ? { width: `${ring * 200}cqmin`, height: `${ring * 164}cqmin` } : {}) }}
        />
      </div>
    </Field>
  );
}

