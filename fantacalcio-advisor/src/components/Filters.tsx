import React, { useState, useEffect, useRef } from 'react';
import { ScoredPlayer } from '../lib/types';
import './Filters.css';

interface FiltersProps {
  ruoloFilter: string;
  squadraFilter: string;
  onRuoloChange: (ruolo: string) => void;
  onSquadraChange: (squadra: string) => void;
  squadre: string[];
  showPGvFilter?: boolean;
  minPGv?: number;
  onMinPGvChange?: (val: number) => void;
  showFuoriListaFilter?: boolean;
  excludeFuoriLista?: boolean;
  onExcludeFuoriListaChange?: (val: boolean) => void;
  searchText?: string;
  onSearchChange?: (val: string) => void;
}

export function Filters({
  ruoloFilter,
  squadraFilter,
  onRuoloChange,
  onSquadraChange,
  squadre,
  showPGvFilter = false,
  minPGv = 0,
  onMinPGvChange,
  showFuoriListaFilter = false,
  excludeFuoriLista = false,
  onExcludeFuoriListaChange,
  searchText = '',
  onSearchChange,
}: FiltersProps) {
  // Debounce per la ricerca
  const [localSearch, setLocalSearch] = useState(searchText);
  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }
    debounceRef.current = window.setTimeout(() => {
      if (onSearchChange) {
        onSearchChange(localSearch);
      }
    }, 200); // 200ms debounce

    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [localSearch, onSearchChange]);

  // Resetta lo stato locale quando cambia dall'esterno
  useEffect(() => {
    setLocalSearch(searchText);
  }, [searchText]);

  return (
    <div className="filters-bar">
      {onSearchChange && (
        <div className="filter-group search-group">
          <label>🔍</label>
          <input
            type="text"
            placeholder="Cerca nome, squadra, ruolo..."
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            className="search-input"
          />
          {localSearch && (
            <button 
              className="clear-search" 
              onClick={() => { setLocalSearch(''); onSearchChange(''); }}
              title="Pulisci ricerca"
            >
              ✕
            </button>
          )}
        </div>
      )}

      <div className="filter-group">
        <label>Ruolo:</label>
        <select value={ruoloFilter} onChange={(e) => onRuoloChange(e.target.value)}>
          <option value="all">Tutti</option>
          <option value="P">P - Portieri</option>
          <option value="D">D - Difensori</option>
          <option value="C">C - Centrocampisti</option>
          <option value="A">A - Attaccanti</option>
        </select>
      </div>

      <div className="filter-group">
        <label>Squadra:</label>
        <select value={squadraFilter} onChange={(e) => onSquadraChange(e.target.value)}>
          <option value="all">Tutte</option>
          {squadre.map(sq => (
            <option key={sq} value={sq}>{sq}</option>
          ))}
        </select>
      </div>

      {showPGvFilter && onMinPGvChange && (
        <div className="filter-group">
          <label>Min PGv: {minPGv}</label>
          <input
            type="range"
            min={0}
            max={15}
            value={minPGv}
            onChange={(e) => onMinPGvChange(parseInt(e.target.value))}
          />
        </div>
      )}

      {showFuoriListaFilter && onExcludeFuoriListaChange && (
        <div className="filter-group checkbox">
          <label>
            <input
              type="checkbox"
              checked={excludeFuoriLista}
              onChange={(e) => onExcludeFuoriListaChange(e.target.checked)}
            />
            Escludi Fuori Lista
          </label>
        </div>
      )}
    </div>
  );
}
