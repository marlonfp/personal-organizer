import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, Globe, Search, X } from 'lucide-react';
import {
  SORTED_COUNTRIES,
  getCountryFlag,
  normalizeCountryText,
  resolveCountry,
  type Country,
} from '../data/countries';

export interface CountrySelectProps {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  error?: string;
  hint?: string;
  id?: string;
  disabled?: boolean;
}

export function CountrySelect({
  label = 'País',
  value,
  onChange,
  placeholder = 'Selecione um país...',
  required = false,
  error,
  hint,
  id,
  disabled = false,
}: CountrySelectProps) {
  const generatedId = useId();
  const fieldId = id || generatedId;
  const listboxId = `${fieldId}-listbox`;

  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const selectedCountry = useMemo(() => resolveCountry(value), [value]);
  const hasUnrecognizedValue = Boolean(value && !selectedCountry);

  const filteredCountries = useMemo(() => {
    const normalized = normalizeCountryText(query);
    if (!normalized) return SORTED_COUNTRIES;

    return SORTED_COUNTRIES.filter((country) => {
      const fields = [
        country.name,
        country.en,
        country.code,
        ...(country.aliases || []),
      ];
      return fields.some((field) => normalizeCountryText(field).includes(normalized));
    });
  }, [query]);

  // Focus search input when opening dropdown
  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      searchInputRef.current?.focus();
    }, 0);
    return () => clearTimeout(timer);
  }, [isOpen]);

  // Scroll highlighted option into view
  useEffect(() => {
    if (!isOpen || !listRef.current) return;
    const option = listRef.current.querySelector<HTMLElement>(
      `[data-index="${highlightedIndex}"]`
    );
    option?.scrollIntoView({ block: 'nearest' });
  }, [highlightedIndex, isOpen]);

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [isOpen]);

  // Capture Escape before parent Modal's document listener closes the entire dialog
  useEffect(() => {
    if (!isOpen) return;
    const handleCaptureKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        setIsOpen(false);
        setQuery('');
      }
    };
    window.addEventListener('keydown', handleCaptureKeyDown, true);
    return () => window.removeEventListener('keydown', handleCaptureKeyDown, true);
  }, [isOpen]);

  const handleSelect = (country: Country) => {
    onChange(country.name);
    setIsOpen(false);
    setQuery('');
  };

  const handleClear = (event: React.MouseEvent) => {
    event.stopPropagation();
    onChange('');
    setQuery('');
  };

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlightedIndex((prev) =>
        filteredCountries.length === 0 ? 0 : (prev + 1) % filteredCountries.length
      );
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlightedIndex((prev) =>
        filteredCountries.length === 0
          ? 0
          : (prev - 1 + filteredCountries.length) % filteredCountries.length
      );
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const target = filteredCountries[highlightedIndex];
      if (target) handleSelect(target);
    }
  };

  return (
    <div ref={containerRef} className="space-y-1.5 relative">
      {label && (
        <label htmlFor={fieldId} className="label">
          {label}
          {required && <span className="text-rose-400 ml-1">*</span>}
        </label>
      )}

      <div className="relative">
        <button
          type="button"
          id={fieldId}
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          onClick={() => {
            if (disabled) return;
            setIsOpen((prev) => !prev);
          }}
          className={`w-full bg-zinc-900 border rounded-lg px-4 py-3 text-left text-sm min-h-[44px] flex items-center justify-between gap-2 outline-none transition-all duration-150 ${
            error
              ? 'border-rose-500/50 focus:ring-2 focus:ring-rose-500 focus:border-rose-500/70'
              : isOpen
                ? 'border-indigo-500/70 ring-2 ring-indigo-500/20'
                : 'border-zinc-700 hover:border-zinc-600 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500/70'
          } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
        >
          <span className="flex items-center gap-2 min-w-0 flex-1">
            {selectedCountry ? (
              <>
                <span className="text-base leading-none flex-shrink-0" aria-hidden="true">
                  {getCountryFlag(selectedCountry.code)}
                </span>
                <span className="text-zinc-50 truncate">{selectedCountry.name}</span>
                <span className="text-[11px] font-mono text-zinc-500 flex-shrink-0">
                  {selectedCountry.code}
                </span>
              </>
            ) : hasUnrecognizedValue ? (
              <>
                <Globe className="w-4 h-4 text-amber-400 flex-shrink-0" />
                <span className="text-zinc-100 truncate">{value}</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 flex-shrink-0">
                  legado
                </span>
              </>
            ) : (
              <>
                <Globe className="w-4 h-4 text-zinc-500 flex-shrink-0" />
                <span className="text-zinc-500 truncate">{placeholder}</span>
              </>
            )}
          </span>

          <span className="flex items-center gap-1 flex-shrink-0">
            {value && !disabled && (
              <span
                role="button"
                tabIndex={-1}
                aria-label="Limpar país"
                onClick={handleClear}
                className="p-1 text-zinc-500 hover:text-zinc-200 rounded hover:bg-zinc-800 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </span>
            )}
            <ChevronDown
              className={`w-4 h-4 text-zinc-500 transition-transform duration-150 ${
                isOpen ? 'rotate-180 text-zinc-300' : ''
              }`}
            />
          </span>
        </button>

        {isOpen && (
          <div
            className="absolute left-0 right-0 mt-1.5 z-50 bg-zinc-900 border border-zinc-700 rounded-lg shadow-2xl shadow-black/60 overflow-hidden"
          >
            <div className="p-2 border-b border-zinc-800">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setHighlightedIndex(0);
                  }}
                  onKeyDown={handleInputKeyDown}
                  placeholder="Buscar país (ex: Brasil, EUA, PT)..."
                  aria-label="Buscar país"
                  className="w-full bg-zinc-950 border border-zinc-700/80 rounded-md pl-8 pr-8 py-2 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-indigo-500/70 focus:ring-1 focus:ring-indigo-500/30"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setHighlightedIndex(0);
                    }}
                    aria-label="Limpar busca"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div
              ref={listRef}
              id={listboxId}
              role="listbox"
              aria-label={label}
              className="max-h-56 overflow-y-auto scrollbar-thin py-1"
            >
              {filteredCountries.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-6 px-3">
                  Nenhum país encontrado para "{query}"
                </p>
              ) : (
                filteredCountries.map((country, index) => {
                  const isSelected = selectedCountry?.code === country.code;
                  const isHighlighted = index === highlightedIndex;

                  return (
                    <button
                      key={country.code}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      data-index={index}
                      onMouseEnter={() => setHighlightedIndex(index)}
                      onClick={() => handleSelect(country)}
                      className={`w-full px-3 py-2 text-left text-sm flex items-center justify-between gap-2 transition-colors ${
                        isSelected
                          ? 'bg-indigo-600/20 text-indigo-200'
                          : isHighlighted
                            ? 'bg-zinc-800 text-zinc-100'
                            : 'text-zinc-300 hover:bg-zinc-800/70'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span className="text-base leading-none flex-shrink-0" aria-hidden="true">
                          {getCountryFlag(country.code)}
                        </span>
                        <span className="truncate">{country.name}</span>
                      </span>
                      <span className="text-[11px] font-mono text-zinc-500 flex-shrink-0">
                        {country.code}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Hidden input for native required form validation */}
      {required && (
        <input
          type="text"
          tabIndex={-1}
          aria-hidden="true"
          required
          value={value}
          onChange={() => {}}
          className="sr-only"
        />
      )}

      {error && <p className="text-xs text-rose-400" role="alert">{error}</p>}
      {hint && !error && <p className="text-xs text-zinc-500">{hint}</p>}
    </div>
  );
}
