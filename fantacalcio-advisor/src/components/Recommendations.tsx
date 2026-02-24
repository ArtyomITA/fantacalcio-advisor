import React, { useState, useEffect, useMemo } from 'react';
import { Recommendation, ScoredPlayer, AlgorithmType, ALGORITHM_DESCRIPTIONS, Player } from '../lib/types';
import { Table, RuoloBadge, ScoreBadge, NewBadge, FuoriListaBadge } from './Table';
import { 
  runAlgorithmComparison, 
  ComparisonResult, 
  AlgorithmMetrics,
  countRoleDistributionInTopN 
} from '../lib/evaluation';
import { getRecommendations } from '../lib/reco';
import './Recommendations.css';

interface RecommendationsProps {
  recommendations: Recommendation[];
  onSelectReplacement?: (released: ScoredPlayer, replacement: ScoredPlayer) => void;
  algorithmType?: AlgorithmType;
  isLoading?: boolean;
  // Nuove props per test mode
  teamPlayers?: Player[];
  svincolati?: Player[];
  teamName?: string;
}

/**
 * Badge per il livello di rischio
 */
function RiskBadge({ risk }: { risk?: 'low' | 'medium' | 'high' }) {
  if (!risk) return null;
  const colors = { low: '#28a745', medium: '#ffc107', high: '#dc3545' };
  const labels = { low: 'Basso', medium: 'Medio', high: 'Alto' };
  return (
    <span 
      className="risk-badge" 
      style={{ backgroundColor: colors[risk], color: risk === 'medium' ? '#333' : '#fff' }}
    >
      ⚠️ Rischio: {labels[risk]}
    </span>
  );
}

/**
 * Badge per la confidence
 */
function ConfidenceBadge({ confidence }: { confidence?: number }) {
  if (confidence === undefined) return null;
  const pct = Math.round(confidence * 100);
  const color = pct >= 80 ? '#28a745' : pct >= 60 ? '#ffc107' : '#dc3545';
  return (
    <span className="confidence-badge" style={{ borderColor: color, color }}>
      📊 {pct}% affidabilità
    </span>
  );
}

/**
 * Colonna singola per un algoritmo nel test mode
 */
function AlgorithmColumn({ 
  algorithmType, 
  recommendations, 
  metrics,
  isLoading,
  hiddenRoles,
  isWinner 
}: { 
  algorithmType: AlgorithmType;
  recommendations: Recommendation[];
  metrics?: AlgorithmMetrics;
  isLoading: boolean;
  hiddenRoles: Set<string>;
  isWinner: boolean;
}) {
  const filteredRecs = useMemo(() => {
    if (hiddenRoles.size === 0) return recommendations;
    return recommendations.filter(r => !hiddenRoles.has(r.toRelease.ruolo));
  }, [recommendations, hiddenRoles]);

  const roleDistribution = useMemo(() => {
    return countRoleDistributionInTopN(recommendations, 10);
  }, [recommendations]);

  return (
    <div className={`algorithm-column ${isWinner ? 'winner' : ''}`}>
      <div className="column-header">
        <h4>{ALGORITHM_DESCRIPTIONS[algorithmType].label}</h4>
        {isWinner && <span className="winner-badge">🏆 Migliore</span>}
      </div>
      
      {metrics && (
        <div className="column-metrics">
          <div className="metric">
            <span className="metric-label">⏱️ Tempo</span>
            <span className="metric-value">{metrics.executionTimeMs.toFixed(0)}ms</span>
          </div>
          <div className="metric">
            <span className="metric-label">📈 Δ Score</span>
            <span className="metric-value">{metrics.avgDeltaScore.toFixed(2)}</span>
          </div>
          <div className="metric">
            <span className="metric-label">🎯 Conf.</span>
            <span className="metric-value">{(metrics.avgConfidence * 100).toFixed(0)}%</span>
          </div>
          <div className="metric">
            <span className="metric-label">📊 Count</span>
            <span className="metric-value">{metrics.recommendationCount}</span>
          </div>
        </div>
      )}
      
      <div className="role-distribution">
        <span className="role-chip" title="Portieri">P: {roleDistribution.P}</span>
        <span className="role-chip" title="Difensori">D: {roleDistribution.D}</span>
        <span className="role-chip" title="Centrocampisti">C: {roleDistribution.C}</span>
        <span className="role-chip" title="Attaccanti">A: {roleDistribution.A}</span>
      </div>
      
      {isLoading ? (
        <div className="column-loading">
          <div className="loading-spinner small"></div>
          <p>Calcolo...</p>
        </div>
      ) : (
        <div className="column-recommendations">
          {filteredRecs.slice(0, 5).map((rec, idx) => (
            <div key={idx} className="mini-recommendation">
              <div className="mini-header">
                <RuoloBadge ruolo={rec.toRelease.ruolo} />
                <span className="player-name">{rec.toRelease.nome}</span>
                <span className="delta">+{rec.deltaScore.toFixed(2)}</span>
              </div>
              {rec.replacements[0] && (
                <div className="mini-replacement">
                  → {rec.replacements[0].nome}
                  <span className="score">{rec.replacements[0].finalScore.toFixed(1)}</span>
                </div>
              )}
              {rec.confidence !== undefined && (
                <div className="mini-confidence">
                  {(rec.confidence * 100).toFixed(0)}% conf.
                </div>
              )}
            </div>
          ))}
          {filteredRecs.length === 0 && (
            <p className="no-data">Nessuna raccomandazione</p>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Pannello metriche di confronto
 */
function ComparisonMetricsPanel({ result }: { result: ComparisonResult }) {
  return (
    <div className="comparison-metrics-panel">
      <h4>📊 Metriche di Confronto</h4>
      
      <div className="metrics-grid">
        {Object.values(result.metrics).map(m => (
          <div key={m.algorithmType} className="metric-card">
            <h5>{ALGORITHM_DESCRIPTIONS[m.algorithmType].label.split('–')[0]}</h5>
            <div className="metric-row">
              <span>Tempo:</span>
              <strong>{m.executionTimeMs.toFixed(0)}ms</strong>
            </div>
            <div className="metric-row">
              <span>Δ Score medio:</span>
              <strong className={m.avgDeltaScore > 0 ? 'positive' : 'negative'}>
                {m.avgDeltaScore.toFixed(2)}
              </strong>
            </div>
            <div className="metric-row">
              <span>Min/Max:</span>
              <strong>{m.minDeltaScore.toFixed(1)} / {m.maxDeltaScore.toFixed(1)}</strong>
            </div>
            <div className="metric-row">
              <span>Std Dev:</span>
              <strong>±{m.stdDevDeltaScore.toFixed(2)}</strong>
            </div>
            {m.avgVariance !== undefined && (
              <div className="metric-row">
                <span>Varianza MC:</span>
                <strong>±{m.avgVariance.toFixed(2)}</strong>
              </div>
            )}
          </div>
        ))}
      </div>
      
      <div className="overlaps-section">
        <h5>🔗 Sovrapposizioni</h5>
        <div className="overlaps-grid">
          {result.overlaps.map((o, idx) => (
            <div key={idx} className="overlap-item">
              <span className="overlap-algos">
                {ALGORITHM_DESCRIPTIONS[o.algo1].label.split('–')[0].trim()} 
                ↔ 
                {ALGORITHM_DESCRIPTIONS[o.algo2].label.split('–')[0].trim()}
              </span>
              <span className="overlap-value">{o.overlapPercentage.toFixed(0)}%</span>
            </div>
          ))}
        </div>
      </div>
      
      <div className="winner-section">
        <h5>🏆 Vincitore</h5>
        <p><strong>{ALGORITHM_DESCRIPTIONS[result.winner].label}</strong></p>
        <p className="winner-reason">{result.winnerReason}</p>
      </div>
    </div>
  );
}

export function Recommendations({ 
  recommendations, 
  onSelectReplacement, 
  algorithmType = AlgorithmType.NO_ALGO,
  isLoading = false,
  teamPlayers = [],
  svincolati = [],
  teamName = 'Team',
}: RecommendationsProps) {
  // State per test mode
  const [testMode, setTestMode] = useState(false);
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [isRunningComparison, setIsRunningComparison] = useState(false);
  const [comparisonResult, setComparisonResult] = useState<ComparisonResult | null>(null);
  const [allRecommendations, setAllRecommendations] = useState<Record<AlgorithmType, Recommendation[]>>({} as any);
  
  // State per nascondere ruoli (checkbox multiple)
  const [hiddenRoles, setHiddenRoles] = useState<Set<string>>(new Set());
  
  // Toggle nascondere un ruolo
  const toggleRoleVisibility = (ruolo: string) => {
    setHiddenRoles(prev => {
      const next = new Set(prev);
      if (next.has(ruolo)) {
        next.delete(ruolo);
      } else {
        next.add(ruolo);
      }
      return next;
    });
  };
  
  // Esegui confronto quando si attiva test mode
  useEffect(() => {
    if (!testMode || teamPlayers.length === 0 || svincolati.length === 0) {
      return;
    }
    
    let cancelled = false;
    
    const runComparison = async () => {
      setIsRunningComparison(true);
      
      try {
        // Esegui tutti gli algoritmi
        const algorithms = [
          AlgorithmType.NO_ALGO,
          AlgorithmType.ALGO1_ADVANCED,
          AlgorithmType.ALGO2_ML,
          AlgorithmType.ALGO3_SIM,
        ];
        
        const results: Record<AlgorithmType, Recommendation[]> = {} as any;
        
        for (const algo of algorithms) {
          if (cancelled) return;
          const recs = await getRecommendations(teamPlayers, svincolati, algo, {
            logTiming: true,
          });
          results[algo] = recs;
        }
        
        if (!cancelled) {
          setAllRecommendations(results);
          
          // Calcola metriche di confronto
          const comparison = await runAlgorithmComparison(
            teamPlayers, 
            svincolati, 
            teamName,
            { logToConsole: true }
          );
          setComparisonResult(comparison);
        }
      } catch (error) {
        console.error('Errore durante il confronto:', error);
      } finally {
        if (!cancelled) {
          setIsRunningComparison(false);
        }
      }
    };
    
    runComparison();
    
    return () => { cancelled = true; };
  }, [testMode, teamPlayers, svincolati, teamName]);

  // Render loading state
  if (isLoading && !testMode) {
    return (
      <div className="recommendations-loading">
        <div className="loading-spinner"></div>
        <p>Calcolo raccomandazioni con {ALGORITHM_DESCRIPTIONS[algorithmType].label}...</p>
      </div>
    );
  }

  // Render empty state
  if (recommendations.length === 0 && !testMode) {
    return (
      <div className="recommendations-empty">
        <p>Nessuna raccomandazione disponibile. Carica i dati per vedere i suggerimenti.</p>
      </div>
    );
  }

  return (
    <div className="recommendations-container">
      <div className="recommendations-header">
        <h2>📋 Consigli di Riparazione</h2>
        <div className="header-controls">
          {!testMode && (
            <span className="algorithm-badge">
              {ALGORITHM_DESCRIPTIONS[algorithmType].label}
            </span>
          )}
          <label className="test-mode-toggle">
            <input 
              type="checkbox" 
              checked={testMode} 
              onChange={e => setTestMode(e.target.checked)}
            />
            <span className="toggle-slider"></span>
            <span className="toggle-label">🧪 Test Mode</span>
          </label>
        </div>
      </div>
      
      {/* TEST MODE VIEW */}
      {testMode ? (
        <div className="test-mode-container">
          <div className="test-mode-header">
            <h3>🧪 Modalità Test Algoritmi</h3>
            <p>Confronto affiancato delle raccomandazioni generate da ciascun algoritmo</p>
            
            {/* Filtri per ruolo - checkbox per nascondere */}
            <div className="role-visibility-filters">
              <span className="filter-label">Nascondi ruoli:</span>
              <label className="role-checkbox">
                <input 
                  type="checkbox" 
                  checked={hiddenRoles.has('P')} 
                  onChange={() => toggleRoleVisibility('P')} 
                />
                <span className="role-chip-P">P</span>
              </label>
              <label className="role-checkbox">
                <input 
                  type="checkbox" 
                  checked={hiddenRoles.has('D')} 
                  onChange={() => toggleRoleVisibility('D')} 
                />
                <span className="role-chip-D">D</span>
              </label>
              <label className="role-checkbox">
                <input 
                  type="checkbox" 
                  checked={hiddenRoles.has('C')} 
                  onChange={() => toggleRoleVisibility('C')} 
                />
                <span className="role-chip-C">C</span>
              </label>
              <label className="role-checkbox">
                <input 
                  type="checkbox" 
                  checked={hiddenRoles.has('A')} 
                  onChange={() => toggleRoleVisibility('A')} 
                />
                <span className="role-chip-A">A</span>
              </label>
            </div>
          </div>
          
          {isRunningComparison ? (
            <div className="comparison-loading">
              <div className="loading-spinner"></div>
              <p>Esecuzione confronto algoritmi in corso...</p>
            </div>
          ) : (
            <>
              {/* Griglia colonne algoritmi */}
              <div className="algorithms-grid">
                {[
                  AlgorithmType.NO_ALGO,
                  AlgorithmType.ALGO1_ADVANCED,
                  AlgorithmType.ALGO2_ML,
                  AlgorithmType.ALGO3_SIM,
                ].map(algo => (
                  <AlgorithmColumn
                    key={algo}
                    algorithmType={algo}
                    recommendations={allRecommendations[algo] || []}
                    metrics={comparisonResult?.metrics[algo]}
                    isLoading={isRunningComparison}
                    hiddenRoles={hiddenRoles}
                    isWinner={comparisonResult?.winner === algo}
                  />
                ))}
              </div>
              
              {/* Pannello metriche */}
              {comparisonResult && (
                <ComparisonMetricsPanel result={comparisonResult} />
              )}
            </>
          )}
        </div>
      ) : (
        /* NORMAL VIEW */
        <div className="recommendations-list">
          {recommendations.map((rec, idx) => (
            <div key={idx} className={`recommendation-card ${rec.toRelease.fuoriLista ? 'urgent' : ''}`}>
              <div className="release-section">
                <div className="section-header">
                  <span className="label">Da svincolare</span>
                  {rec.toRelease.fuoriLista && <span className="urgent-badge">PRIORITARIO</span>}
                </div>
                <div className="player-info">
                  <RuoloBadge ruolo={rec.toRelease.ruolo} />
                  <span className="player-name">
                    {rec.toRelease.nome}
                    {rec.toRelease.fuoriLista && <FuoriListaBadge />}
                  </span>
                  <span className="player-details">
                    {rec.toRelease.squadra} | €{rec.toRelease.costo}
                  </span>
                  <ScoreBadge score={rec.toRelease.finalScore} />
                </div>
              </div>

              <div className="arrow">→</div>

              <div className="replacements-section">
                <div className="section-header">
                  <span className="label">Possibili sostituzioni</span>
                  {rec.deltaScore > 0 && (
                    <span className="delta-positive">+{rec.deltaScore.toFixed(2)} score</span>
                  )}
                </div>
                <div className="replacements-list">
                  {rec.replacements.slice(0, 5).map((repl, ridx) => (
                    <div
                      key={ridx}
                      className="replacement-item"
                      onClick={() => onSelectReplacement?.(rec.toRelease, repl)}
                    >
                      <span className="rank">#{ridx + 1}</span>
                      <span className="player-name">
                        {repl.nome}
                        {repl.pgv < 5 && repl.quot >= 10 && <NewBadge />}
                      </span>
                      <span className="player-details">
                        {repl.squadra} | PGv: {repl.pgv}
                      </span>
                      <ScoreBadge score={repl.finalScore} />
                    </div>
                  ))}
                  {rec.replacements.length === 0 && (
                    <div className="no-replacements">Nessun sostituto disponibile</div>
                  )}
                </div>
              </div>
              
              {/* Metadati algoritmo avanzato */}
              {(rec.confidence !== undefined || rec.riskLevel || rec.notes) && (
                <div className="recommendation-meta">
                  <ConfidenceBadge confidence={rec.confidence} />
                  <RiskBadge risk={rec.riskLevel} />
                  {rec.notes && <span className="rec-notes">{rec.notes}</span>}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
