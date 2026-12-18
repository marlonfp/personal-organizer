import { forwardRef, memo, useCallback } from 'react';

export type FormFieldType = 'text' | 'number' | 'email' | 'url' | 'password' | 'tel' | 'select' | 'textarea';

export interface FormFieldProps {
  label: string;
  type?: FormFieldType;
  error?: string;
  hint?: string;
  options?: Array<{ value: string; label: string }>;
  placeholder?: string;
  className?: string;
  required?: boolean;
  value?: string | number;
  onChange?: (value: string) => void;
  rows?: number;
  step?: string;
  min?: string;
  max?: string;
  id?: string;
  children?: React.ReactNode;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  autoComplete?: string;
  disabled?: boolean;
  inputMode?: 'numeric' | 'decimal' | 'text' | 'email' | 'url' | 'tel';
}

const FormField = memo(forwardRef<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, FormFieldProps>(
  (
    {
      label,
      type = 'text',
      error,
      hint,
      options,
      placeholder,
      className,
      required,
      id,
      onChange,
      value,
      rows,
      leftIcon,
      rightIcon,
      autoComplete,
      disabled,
      inputMode,
      ...props
    },
    ref
  ) => {
    const fieldId = id || label.toLowerCase().replace(/\s+/g, '-');

    const baseInputClasses =
      'w-full bg-zinc-900 border rounded-lg px-4 py-3 text-zinc-50 placeholder-zinc-500 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500/70 transition-all duration-150 text-sm min-h-[44px]';
    const errorClasses = 'border-rose-500/50 focus:ring-rose-500 focus:border-rose-500/70';
    const defaultClasses = 'border-zinc-700';

    const handleChange = useCallback((e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      const newValue = e.target.value;
      if (onChange) {
        onChange(newValue);
      }
    }, [onChange]);

    // Ensure value is always a string for controlled inputs
    const inputValue = value === undefined || value === null ? '' : String(value);

    const renderInput = () => {
      const inputClasses = `${baseInputClasses} ${error ? errorClasses : defaultClasses} ${className || ''} ${leftIcon ? 'pl-10' : ''} ${rightIcon ? 'pr-10' : ''}`;

      if (type === 'select') {
        return (
          <div className="relative">
            {leftIcon && (
              <div className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none">
                {leftIcon}
              </div>
            )}
            <select
              ref={ref as any}
              id={fieldId}
              className={inputClasses}
              required={required}
              value={inputValue}
              onChange={handleChange}
              disabled={disabled}
              {...props}
            >
              {options?.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            {rightIcon && (
              <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
                {rightIcon}
              </div>
            )}
          </div>
        );
      }

      if (type === 'textarea') {
        return (
          <div className="relative">
            {leftIcon && (
              <div className="absolute left-3 top-3 text-zinc-500 pointer-events-none">
                {leftIcon}
              </div>
            )}
            <textarea
              ref={ref as any}
              id={fieldId}
              className={`${inputClasses} resize-y min-h-[100px]`}
              placeholder={placeholder}
              required={required}
              value={inputValue}
              onChange={handleChange}
              rows={rows}
              disabled={disabled}
              {...props}
            />
            {rightIcon && (
              <div className="absolute right-3 top-3 pointer-events-none">
                {rightIcon}
              </div>
            )}
          </div>
        );
      }

      return (
        <div className="relative">
          {leftIcon && (
            <div className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500 pointer-events-none">
              {leftIcon}
            </div>
          )}
          <input
            ref={ref as any}
            type={type}
            id={fieldId}
            className={inputClasses}
            placeholder={placeholder}
            required={required}
            value={inputValue}
            onChange={handleChange}
            autoComplete={autoComplete}
            disabled={disabled}
            inputMode={inputMode}
            {...props}
          />
          {rightIcon && (
            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
              {rightIcon}
            </div>
          )}
        </div>
      );
    };

    return (
      <div className="space-y-1.5">
        <label htmlFor={fieldId} className="label">
          {label}
          {required && <span className="text-rose-400 ml-1">*</span>}
        </label>
        {renderInput()}
        {error && <p className="text-xs text-rose-400" role="alert">{error}</p>}
        {hint && !error && <p className="text-xs text-zinc-500">{hint}</p>}
      </div>
    );
  }
));

FormField.displayName = 'FormField';

export { FormField };