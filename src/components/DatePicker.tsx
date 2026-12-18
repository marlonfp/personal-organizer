import { forwardRef, useState, useRef, useEffect } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { format, parseISO, startOfMonth, endOfMonth, startOfWeek, endOfWeek, addDays, addMonths, subMonths, isSameDay, isSameMonth, isBefore } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface DatePickerProps {
  label?: string;
  error?: string;
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  className?: string;
  disabled?: boolean;
  'aria-label'?: string;
}

export const DatePicker = forwardRef<HTMLInputElement, DatePickerProps>(
  ({ label, error, value, onChange, placeholder, required, className, disabled, 'aria-label': ariaLabel, ...props }, ref) => {
    const [isOpen, setIsOpen] = useState(false);
    // Use fixed initial date for SSR consistency, sync with value in useEffect
    const [currentMonth, setCurrentMonth] = useState<Date>(() => new Date('2024-01-01'));
    const [selectedDate, setSelectedDate] = useState<Date | null>(() => null);
    const inputRef = useRef<HTMLInputElement>(null);
    const pickerRef = useRef<HTMLDivElement>(null);
    const [isHydrated, setIsHydrated] = useState(false);

    useEffect(() => {
      setIsHydrated(true);
    }, []);

    useEffect(() => {
      if (value) {
        const parsed = parseISO(value);
        setSelectedDate(parsed);
        setCurrentMonth(parsed);
      }
    }, [value]);

    useEffect(() => {
      function handleClickOutside(event: MouseEvent) {
        if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) {
          setIsOpen(false);
        }
      }
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    useEffect(() => {
      if (value) {
        const parsed = parseISO(value);
        setSelectedDate(parsed);
        setCurrentMonth(parsed);
      } else {
        setSelectedDate(null);
      }
    }, [value]);

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = e.target.value;
      onChange?.(val);
      if (val) {
        const parsed = parseISO(val);
        setSelectedDate(parsed);
        setCurrentMonth(parsed);
      } else {
        setSelectedDate(null);
      }
    };

    const handleDayClick = (day: Date) => {
      const formatted = format(day, 'yyyy-MM-dd');
      onChange?.(formatted);
      setSelectedDate(day);
      setIsOpen(false);
      inputRef.current?.focus();
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
      if (!isOpen) return;
      let newDate = selectedDate || currentMonth;
      switch (e.key) {
        case 'ArrowLeft':
          e.preventDefault();
          newDate = addDays(newDate, -1);
          break;
        case 'ArrowRight':
          e.preventDefault();
          newDate = addDays(newDate, 1);
          break;
        case 'ArrowUp':
          e.preventDefault();
          newDate = addDays(newDate, -7);
          break;
        case 'ArrowDown':
          e.preventDefault();
          newDate = addDays(newDate, 7);
          break;
        case 'Enter':
          e.preventDefault();
          handleDayClick(newDate);
          return;
        case 'Escape':
          setIsOpen(false);
          return;
      }
      if (isSameMonth(newDate, currentMonth)) {
        setSelectedDate(newDate);
      } else {
        setCurrentMonth(newDate);
        setSelectedDate(newDate);
      }
    };

    const firstDayOfCalendar = startOfWeek(startOfMonth(currentMonth), { weekStartsOn: 0 });
    const lastDayOfCalendar = endOfWeek(endOfMonth(currentMonth), { weekStartsOn: 0 });

    const weeks: Date[][] = [];
    let currentDay = firstDayOfCalendar;
    while (isBefore(currentDay, lastDayOfCalendar) || isSameDay(currentDay, lastDayOfCalendar)) {
      const week: Date[] = [];
      for (let i = 0; i < 7; i++) {
        week.push(currentDay);
        currentDay = addDays(currentDay, 1);
      }
      weeks.push(week);
    }

    // Use fixed date for SSR, update on client mount
    const [today, setToday] = useState<Date>(() => new Date('2024-01-01'));

    useEffect(() => {
      setIsHydrated(true);
      setToday(new Date());
    }, []);

    const monthYear = format(currentMonth, 'MMMM yyyy', { locale: ptBR });

    return (
      <div className={`relative ${className || ''}`} ref={pickerRef}>
        {label && <label className="label">{label}</label>}
        <div className="relative">
          <input
            ref={ref}
            type="text"
            inputMode="numeric"
            placeholder={placeholder || 'DD/MM/AAAA'}
            value={selectedDate ? format(selectedDate, 'dd/MM/yyyy', { locale: ptBR }) : ''}
            onChange={handleInputChange}
            onClick={() => !disabled && setIsOpen(true)}
            onFocus={() => !disabled && setIsOpen(true)}
            onKeyDown={handleKeyDown}
            required={required}
            disabled={disabled}
            aria-label={ariaLabel}
            className={`input pr-10 ${error ? 'border-rose-500/50 focus:ring-rose-500' : ''} ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
            readOnly
            {...props}
          />
          <Calendar className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500 pointer-events-none" strokeWidth={1.75} />
        </div>

        {isOpen && (
          <div className="fixed z-50 mt-1.5 w-72 bg-zinc-900 border border-zinc-800 rounded-lg shadow-xl overflow-hidden animate-in fade-in-0 zoom-in-95 duration-150">
            {/* Header */}
            <div className="flex items-center justify-between px-3 py-2 border-b border-zinc-800">
              <button
                type="button"
                onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
                className="p-1 text-zinc-500 hover:text-zinc-300 rounded hover:bg-zinc-800"
                aria-label="Mês anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-sm font-medium text-zinc-100 capitalize">{monthYear}</span>
              <button
                type="button"
                onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
                className="p-1 text-zinc-500 hover:text-zinc-300 rounded hover:bg-zinc-800"
                aria-label="Próximo mês"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Weekdays */}
            <div className="grid grid-cols-7 px-3 py-2 text-xs text-zinc-500 border-b border-zinc-800">
              {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((day, i) => (
                <div key={i} className="text-center py-1">{day}</div>
              ))}
            </div>

            {/* Days */}
            <div className="grid grid-cols-7 gap-0.5 p-2">
              {weeks.map((week, w) => (
                <div key={w} className="contents">
                  {week.map((day, d) => {
                    const isCurrentMonth = isSameMonth(day, currentMonth);
                    const isSelected = selectedDate && isSameDay(day, selectedDate);
                    const isToday = isHydrated && isSameDay(day, today);
                    const isDisabled = !isCurrentMonth;

                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => isCurrentMonth && handleDayClick(day)}
                        disabled={isDisabled}
                        className={`
                          relative h-8 w-full rounded-md text-sm font-medium transition-colors
                          ${isSelected
                            ? 'bg-zinc-100 text-zinc-950'
                            : isToday
                            ? 'text-zinc-100 ring-1 ring-zinc-400 hover:bg-zinc-800'
                            : isCurrentMonth
                            ? 'text-zinc-300 hover:bg-zinc-800'
                            : 'text-zinc-600'
                          }
                          ${isDisabled ? 'opacity-40 cursor-not-allowed' : ''}
                        `}
                        aria-label={format(day, 'dd/MM/yyyy', { locale: ptBR })}
                        aria-selected={isSelected ? 'true' : 'false'}
                        aria-current={isToday ? 'date' : undefined}
                      >
                        {day.getDate()}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between px-3 py-2 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  setSelectedDate(now);
                  const formatted = format(now, 'yyyy-MM-dd');
                  onChange?.(formatted);
                  setIsOpen(false);
                }}
                className="text-xs text-zinc-400 hover:text-zinc-200"
              >
                Hoje
              </button>
              <button
                type="button"
                onClick={() => {
                  onChange?.('');
                  setSelectedDate(null);
                  setIsOpen(false);
                }}
                className="text-xs text-rose-400 hover:text-rose-300"
              >
                Limpar
              </button>
            </div>
          </div>
        )}

        {error && <p className="text-xs text-rose-400 mt-1.5">{error}</p>}
      </div>
    );
  }
);

DatePicker.displayName = 'DatePicker';