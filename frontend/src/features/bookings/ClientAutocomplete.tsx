import { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { bookingsApi, type ClientSearchHit } from './api';

interface ClientAutocompleteProps {
  selected: ClientSearchHit | null;
  onSelect: (client: ClientSearchHit | null) => void;
  placeholder?: string;
  inputId?: string;
}

export function ClientAutocomplete({
  selected,
  onSelect,
  placeholder = 'Cerca per nome, cognome o #ID...',
  inputId,
}: ClientAutocompleteProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ClientSearchHit[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setOpen(false);
      return;
    }

    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await bookingsApi.searchClients(trimmed, 8);
        setResults(res.content ?? []);
        setOpen(true);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 220);

    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  if (selected) {
    const code = selected.clientCode ? `#${selected.clientCode} ` : '';
    return (
      <div className="p-2 rounded-lg bg-brand-500/15 border border-brand-500/40 flex items-center justify-between text-xs">
        <span className="font-bold text-brand-400">
          {code}
          {selected.firstName} {selected.lastName}
        </span>
        <button
          type="button"
          onClick={() => {
            onSelect(null);
            setQuery('');
          }}
          className="text-brand-400 hover:text-txt-primary p-0.5 rounded transition-colors"
          aria-label="Rimuovi cliente selezionato"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-txt-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          id={inputId}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => {
            if (results.length > 0) setOpen(true);
          }}
          placeholder={placeholder}
          autoComplete="off"
          className="input pl-8 text-xs sm:text-sm rounded-lg w-full"
        />
      </div>

      {open && (
        <div className="absolute left-0 right-0 top-full mt-1 bg-surface border border-surface-border rounded-xl shadow-2xl z-50 max-h-52 overflow-y-auto divide-y divide-surface-border">
          {loading ? (
            <div className="p-3 text-xs text-txt-muted text-center">Ricerca...</div>
          ) : results.length === 0 ? (
            <div className="p-3 text-xs text-txt-muted text-center">Nessun cliente trovato</div>
          ) : (
            results.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => {
                  onSelect(u);
                  setOpen(false);
                  setQuery('');
                }}
                className="w-full text-left p-2.5 hover:bg-surface-elevated cursor-pointer flex items-center justify-between text-xs transition-colors"
              >
                <span className="font-semibold text-txt-primary">
                  {u.clientCode ? (
                    <span className="font-mono text-brand-400 mr-1.5">#{u.clientCode}</span>
                  ) : null}
                  {u.firstName} {u.lastName}
                </span>
                <span className="text-txt-muted font-mono">{u.phone || ''}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
