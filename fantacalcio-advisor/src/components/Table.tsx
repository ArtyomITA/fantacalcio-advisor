import React, { useMemo } from 'react';
import { ScoredPlayer, Player } from '../lib/types';
import './Table.css';

interface Column<T> {
  key: keyof T | string;
  label: string;
  render?: (value: unknown, row: T) => React.ReactNode;
  sortable?: boolean;
  width?: string;
}

interface TableProps<T> {
  data: T[];
  columns: Column<T>[];
  sortKey?: string;
  sortDirection?: 'asc' | 'desc';
  onSort?: (key: string) => void;
  rowClassName?: (row: T) => string;
  emptyMessage?: string;
}

export function Table<T>({
  data,
  columns,
  sortKey,
  sortDirection,
  onSort,
  rowClassName,
  emptyMessage = 'Nessun dato',
}: TableProps<T>) {
  return (
    <div className="table-container">
      <table className="data-table">
        <thead>
          <tr>
            {columns.map(col => (
              <th
                key={String(col.key)}
                style={{ width: col.width }}
                className={col.sortable ? 'sortable' : ''}
                onClick={() => col.sortable && onSort?.(String(col.key))}
              >
                {col.label}
                {col.sortable && sortKey === col.key && (
                  <span className="sort-indicator">
                    {sortDirection === 'asc' ? ' ▲' : ' ▼'}
                  </span>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="empty-message">
                {emptyMessage}
              </td>
            </tr>
          ) : (
            data.map((row, idx) => (
              <tr key={idx} className={rowClassName?.(row)}>
                {columns.map(col => (
                  <td key={String(col.key)}>
                    {col.render
                      ? col.render(row[col.key as keyof T], row)
                      : String(row[col.key as keyof T] ?? '')}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

// Componenti helper per rendering speciale
export function ScoreBadge({ score }: { score: number }) {
  const colorClass = score >= 8 ? 'score-high' : score >= 6 ? 'score-mid' : 'score-low';
  return <span className={`score-badge ${colorClass}`}>{score.toFixed(2)}</span>;
}

export function RuoloBadge({ ruolo }: { ruolo: string }) {
  const colorMap: Record<string, string> = {
    P: 'ruolo-p',
    D: 'ruolo-d',
    C: 'ruolo-c',
    A: 'ruolo-a',
  };
  return <span className={`ruolo-badge ${colorMap[ruolo] || ''}`}>{ruolo}</span>;
}

export function NewBadge() {
  return <span className="new-badge">NEW</span>;
}

export function FuoriListaBadge() {
  return <span className="fuori-lista-badge">⚠ FL</span>;
}

// Colonne predefinite per giocatori
export function getPlayerColumns(showOwner = false): Column<ScoredPlayer>[] {
  const columns: Column<ScoredPlayer>[] = [
    {
      key: 'nome',
      label: 'Nome',
      sortable: true,
      render: (_, row) => (
        <div className="player-name">
          {row.nome}
          {row.pgv < 5 && row.quot >= 10 && <NewBadge />}
          {row.fuoriLista && <FuoriListaBadge />}
        </div>
      ),
    },
    {
      key: 'ruolo',
      label: 'R',
      sortable: true,
      width: '40px',
      render: (_, row) => <RuoloBadge ruolo={row.ruolo} />,
    },
    {
      key: 'squadra',
      label: 'Sq.',
      sortable: true,
      width: '60px',
    },
    {
      key: 'pgv',
      label: 'PGv',
      sortable: true,
      width: '50px',
    },
    {
      key: 'mv',
      label: 'MV',
      sortable: true,
      width: '50px',
      render: (v) => typeof v === 'number' ? v.toFixed(2) : String(v ?? ''),
    },
    {
      key: 'fm',
      label: 'FM',
      sortable: true,
      width: '50px',
      render: (v) => typeof v === 'number' ? v.toFixed(2) : String(v ?? ''),
    },
    {
      key: 'quot',
      label: 'Q',
      sortable: true,
      width: '40px',
    },
    {
      key: 'costo',
      label: '€',
      sortable: true,
      width: '50px',
    },
    {
      key: 'finalScore',
      label: 'Score',
      sortable: true,
      width: '70px',
      render: (_, row) => <ScoreBadge score={row.finalScore} />,
    },
  ];

  if (showOwner) {
    columns.splice(3, 0, {
      key: 'owner',
      label: 'Owner',
      sortable: true,
      width: '100px',
    });
  }

  return columns;
}

/**
 * Badge per giocatore rimosso
 */
export function RemovedBadge() {
  return <span className="removed-badge">🚫 RIMOSSO</span>;
}

/**
 * Opzioni per colonna azioni svincolati
 */
export interface FreeAgentActionsOptions {
  onRemove: (player: Player) => void;
  onRestore: (player: Player) => void;
  isRemoved: (player: Player) => boolean;
  showRemoved: boolean;
}

/**
 * Genera colonne per tabella svincolati con azioni
 */
export function getSvincolatiColumns(
  actions?: FreeAgentActionsOptions
): Column<ScoredPlayer>[] {
  const baseColumns = getPlayerColumns(false);
  
  if (!actions) {
    return baseColumns;
  }
  
  // Modifica colonna nome per mostrare badge rimosso
  const nomeColumnIndex = baseColumns.findIndex(c => c.key === 'nome');
  if (nomeColumnIndex >= 0) {
    const originalRender = baseColumns[nomeColumnIndex].render;
    baseColumns[nomeColumnIndex].render = (_, row) => {
      const isRemoved = actions.isRemoved(row);
      return (
        <div className="player-name">
          {row.nome}
          {row.pgv < 5 && row.quot >= 10 && <NewBadge />}
          {row.fuoriLista && <FuoriListaBadge />}
          {isRemoved && <RemovedBadge />}
        </div>
      );
    };
  }
  
  // Aggiungi colonna azioni
  const actionsColumn: Column<ScoredPlayer> = {
    key: 'actions',
    label: 'Azioni',
    width: '100px',
    render: (_, row) => {
      const isRemoved = actions.isRemoved(row);
      
      if (isRemoved) {
        return (
          <button 
            className="btn-action btn-restore"
            onClick={(e) => {
              e.stopPropagation();
              actions.onRestore(row);
            }}
            title="Ripristina giocatore"
          >
            ↩️ Ripristina
          </button>
        );
      }
      
      return (
        <button 
          className="btn-action btn-remove"
          onClick={(e) => {
            e.stopPropagation();
            actions.onRemove(row);
          }}
          title="Rimuovi giocatore (preso da altro team)"
        >
          ✖️ Rimuovi
        </button>
      );
    },
  };
  
  return [...baseColumns, actionsColumn];
}
