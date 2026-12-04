import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Search } from "lucide-react";

type SearchableSelectOption = string | { value: string; label: string };

type SearchableSelectProps = {
  id?: string;
  isDark: boolean;
  /** Currently selected value. Empty string means "nothing selected". */
  value: string;
  options: SearchableSelectOption[];
  onChange: (value: string) => void;
  placeholder: string;
  /** Adds a first row (e.g. "All") that clears the selection (value ""). */
  clearLabel?: string;
  disabled?: boolean;
  /** Hide the search box for short lists. */
  searchable?: boolean;
  className?: string;
};

const normalize = (option: SearchableSelectOption) =>
  typeof option === "string" ? { value: option, label: option } : option;

export function SearchableSelect({
  id,
  isDark,
  value,
  options,
  onChange,
  placeholder,
  clearLabel,
  disabled = false,
  searchable = true,
  className = "",
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const normalized = useMemo(() => options.map(normalize), [options]);
  const selected = normalized.find((option) => option.value === value);

  const visibleOptions = useMemo(() => {
    const text = query.trim().toLowerCase();
    return text
      ? normalized.filter((option) => option.label.toLowerCase().includes(text))
      : normalized;
  }, [normalized, query]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [open]);

  useEffect(() => {
    if (open && searchable) searchRef.current?.focus();
    if (!open) setQuery("");
  }, [open, searchable]);

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  const select = (next: string) => {
    onChange(next);
    setOpen(false);
  };

  const optionClass = (active: boolean) =>
    `block w-full rounded-md px-3 py-2 text-left text-xs transition ${
      active
        ? isDark
          ? "bg-cyan-300/[0.12] text-cyan-100"
          : "bg-cyan-500/10 text-cyan-700"
        : isDark
          ? "text-slate-300 hover:bg-white/[0.06] hover:text-cyan-100"
          : "text-slate-700 hover:bg-cyan-50 hover:text-cyan-700"
    }`;

  return (
    <div
      ref={rootRef}
      className={`relative min-w-0 ${className}`}
      onKeyDown={(event) => {
        if (event.key === "Escape") setOpen(false);
      }}
    >
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        className={`flex h-10 w-full min-w-0 items-center justify-between gap-2 rounded-lg border px-3 text-left text-xs outline-none transition disabled:cursor-not-allowed disabled:opacity-50 ${
          isDark
            ? "border-white/[0.08] bg-[#03091c]/70 text-slate-300 focus:border-cyan-300/35"
            : "border-slate-200 bg-white text-slate-700 focus:border-cyan-400"
        }`}
      >
        <span
          className={`truncate ${
            selected ? "" : isDark ? "text-slate-500" : "text-slate-400"
          }`}
        >
          {selected?.label ?? placeholder}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          className={`absolute left-0 top-full z-[100] mt-2 w-full min-w-[200px] rounded-lg border p-1 shadow-xl ${
            isDark
              ? "border-white/[0.10] bg-[#0b1835] text-slate-200"
              : "border-slate-200 bg-white text-slate-700"
          }`}
        >
          {searchable && (
            <label className="relative mb-1 block">
              <Search
                className={`pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 ${
                  isDark ? "text-cyan-200/50" : "text-cyan-600/70"
                }`}
              />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search..."
                aria-label="Search options"
                className={`h-9 w-full rounded-md border pl-8 pr-2 text-xs outline-none transition ${
                  isDark
                    ? "border-white/[0.08] bg-[#03091c]/70 text-white placeholder:text-slate-600 focus:border-cyan-300/35"
                    : "border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:border-cyan-400"
                }`}
              />
            </label>
          )}

          <div role="listbox" className="max-h-60 overflow-y-auto">
            {clearLabel && !query.trim() && (
              <button
                type="button"
                role="option"
                aria-selected={value === ""}
                onClick={() => select("")}
                className={optionClass(value === "")}
              >
                {clearLabel}
              </button>
            )}

            {visibleOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={option.value === value}
                onClick={() => select(option.value)}
                className={optionClass(option.value === value)}
              >
                {option.label}
              </button>
            ))}

            {visibleOptions.length === 0 && (
              <p
                className={`px-3 py-2 text-xs ${
                  isDark ? "text-slate-500" : "text-slate-400"
                }`}
              >
                No options found
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
