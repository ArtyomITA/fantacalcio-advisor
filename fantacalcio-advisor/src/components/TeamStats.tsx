import React from 'react';
import './TeamStats.css';

interface TeamStatsProps {
  totalCost: number;
  avgScore: number;
  byRole: Record<string, { count: number; avgScore: number }>;
  fuoriListaCount: number;
  crediti: number;
}

export function TeamStats({ totalCost, avgScore, byRole, fuoriListaCount, crediti }: TeamStatsProps) {
  return (
    <div className="team-stats">
      <div className="stat-item">
        <span className="stat-value">{totalCost}</span>
        <span className="stat-label">Costo Totale</span>
      </div>
      <div className="stat-item">
        <span className="stat-value">{avgScore.toFixed(2)}</span>
        <span className="stat-label">Score Medio</span>
      </div>
      <div className="stat-item">
        <span className="stat-value">{crediti}</span>
        <span className="stat-label">Crediti Disp.</span>
      </div>
      <div className="stat-item warning">
        <span className="stat-value">{fuoriListaCount}</span>
        <span className="stat-label">Fuori Lista</span>
      </div>
      <div className="stat-breakdown">
        {(['P', 'D', 'C', 'A'] as const).map(ruolo => (
          <div key={ruolo} className="role-stat">
            <span className={`role-badge role-${ruolo.toLowerCase()}`}>{ruolo}</span>
            <span className="role-count">{byRole[ruolo]?.count || 0}</span>
            <span className="role-score">{(byRole[ruolo]?.avgScore || 0).toFixed(1)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
