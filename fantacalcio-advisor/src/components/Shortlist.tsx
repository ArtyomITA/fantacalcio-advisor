import React from 'react';
import { ScoredPlayer } from '../lib/types';
import { Table, getPlayerColumns } from './Table';
import './Shortlist.css';

interface ShortlistProps {
  players: ScoredPlayer[];
}

export function Shortlist({ players }: ShortlistProps) {
  // Raggruppa per ruolo
  const byRole = {
    P: players.filter(p => p.ruolo === 'P'),
    D: players.filter(p => p.ruolo === 'D'),
    C: players.filter(p => p.ruolo === 'C'),
    A: players.filter(p => p.ruolo === 'A'),
  };

  const roleLabels = {
    P: '🧤 Portieri',
    D: '🛡️ Difensori',
    C: '⚽ Centrocampisti',
    A: '🎯 Attaccanti',
  };

  return (
    <div className="shortlist-container">
      <h2>📋 Top 54 Market Shortlist</h2>
      <p className="shortlist-description">
        I migliori 54 svincolati bilanciati per ruolo (6P + 16D + 16C + 16A), ordinati per score.
        Esclusi giocatori fuori lista.
      </p>

      <div className="shortlist-grid">
        {(['P', 'D', 'C', 'A'] as const).map(ruolo => (
          <div key={ruolo} className="shortlist-section">
            <h3>{roleLabels[ruolo]} ({byRole[ruolo].length})</h3>
            <Table
              data={byRole[ruolo]}
              columns={getPlayerColumns(false)}
              rowClassName={(row) => row.fuoriLista ? 'fuori-lista-row' : ''}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
