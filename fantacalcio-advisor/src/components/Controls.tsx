import React, { useState, useEffect, useRef } from 'react';
import { ScoringWeights, AppSettings, DEFAULT_WEIGHTS, AlgorithmType, ALGORITHM_DESCRIPTIONS } from '../lib/types';
import './Controls.css';

/**
 * Dettagli tecnici per ogni algoritmo
 */
const ALGORITHM_DETAILS: Record<AlgorithmType, {
  features: string[];
  complexity: 'Bassa' | 'Media' | 'Alta';
  timeEstimate: string;
}> = {
  [AlgorithmType.NO_ALGO]: {
    features: ['FM (Fantamedia)', 'MV (Media Voto)', 'Quotazione', 'FVM', 'Penalità PGv e FL'],
    complexity: 'Bassa',
    timeEstimate: '<100ms',
  },
  [AlgorithmType.ALGO1_ADVANCED]: {
    features: ['Tutto NO_ALGO +', 'xG (Expected Goals)', 'xA (Expected Assists)', 'Costanza difensori', 'Probabilità titolarità', 'Impatto calendario'],
    complexity: 'Media',
    timeEstimate: '~200ms',
  },
  [AlgorithmType.ALGO2_ML]: {
    features: ['Predizioni ML fantapunti', 'Modello AI pre-trained', 'Confidence score', 'Trend performance'],
    complexity: 'Alta',
    timeEstimate: '~500ms',
  },
  [AlgorithmType.ALGO3_SIM]: {
    features: ['Simulazione Monte Carlo', 'Ottimizzazione combinatoria', 'Intervalli di confidenza', 'Risk assessment'],
    complexity: 'Alta',
    timeEstimate: '~1-2s',
  },
  [AlgorithmType.ALGO4_ENSEMBLE]: {
    features: ['Combina tutti gli algoritmi', 'Consensus voting', 'Score pesato', 'Evidenzia accordo'],
    complexity: 'Alta',
    timeEstimate: '~3-5s',
  },
};

interface ControlsProps {
  settings: AppSettings;
  onSettingsChange: (settings: AppSettings) => void;
  onLoadDemo: () => void;
  onExportRecommendations: () => void;
  onExportShortlist: () => void;
  isDataLoaded: boolean;
  selectedTeam: string;
  availableTeams: string[];
  onTeamChange: (team: string) => void;
  selectedAlgorithm: AlgorithmType;
  onAlgorithmChange: (algo: AlgorithmType) => void;
  isLoadingRecommendations?: boolean;
}

/**
 * AlgorithmSelector with toast, details, and loading overlay
 */
function AlgorithmSelector({
  selectedAlgorithm,
  onAlgorithmChange,
  isLoadingRecommendations = false,
}: {
  selectedAlgorithm: AlgorithmType;
  onAlgorithmChange: (algo: AlgorithmType) => void;
  isLoadingRecommendations?: boolean;
}) {
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [showDetails, setShowDetails] = useState(false);
  const [loadingStartTime, setLoadingStartTime] = useState<number | null>(null);
  const [elapsedTime, setElapsedTime] = useState(0);
  const prevAlgoRef = useRef(selectedAlgorithm);

  // Track loading time
  useEffect(() => {
    if (isLoadingRecommendations) {
      setLoadingStartTime(Date.now());
    } else if (loadingStartTime) {
      const elapsed = Date.now() - loadingStartTime;
      setElapsedTime(elapsed);
      setLoadingStartTime(null);
    }
  }, [isLoadingRecommendations]);

  // Update elapsed time every 100ms while loading
  useEffect(() => {
    if (!isLoadingRecommendations || !loadingStartTime) return;
    const interval = setInterval(() => {
      setElapsedTime(Date.now() - loadingStartTime);
    }, 100);
    return () => clearInterval(interval);
  }, [isLoadingRecommendations, loadingStartTime]);

  // Show toast when algorithm changes
  useEffect(() => {
    if (prevAlgoRef.current !== selectedAlgorithm && !isLoadingRecommendations) {
      const prevLabel = ALGORITHM_DESCRIPTIONS[prevAlgoRef.current].label;
      const newLabel = ALGORITHM_DESCRIPTIONS[selectedAlgorithm].label;
      setToastMessage(`✅ Algoritmo cambiato: ${prevLabel} → ${newLabel}`);
      setShowToast(true);
      prevAlgoRef.current = selectedAlgorithm;
      setTimeout(() => setShowToast(false), 3000);
    }
  }, [selectedAlgorithm, isLoadingRecommendations]);

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newAlgo = e.target.value as AlgorithmType;
    if (newAlgo !== selectedAlgorithm) {
      prevAlgoRef.current = selectedAlgorithm;
      onAlgorithmChange(newAlgo);
    }
  };

  const details = ALGORITHM_DETAILS[selectedAlgorithm];

  return (
    <div className="controls-section algorithm-section">
      <h3>🧠 Algoritmo</h3>
      
      {/* Toast notification */}
      {showToast && (
        <div className="algorithm-toast">
          {toastMessage}
        </div>
      )}

      {/* Loading overlay */}
      {isLoadingRecommendations && (
        <div className="algorithm-loading-overlay">
          <div className="algorithm-loading-content">
            <div className="loading-spinner-large"></div>
            <p className="loading-title">⏳ Calcolo in corso...</p>
            <p className="loading-algo">{ALGORITHM_DESCRIPTIONS[selectedAlgorithm].label}</p>
            <p className="loading-time">{(elapsedTime / 1000).toFixed(1)}s</p>
            <p className="loading-estimate">Tempo stimato: {details.timeEstimate}</p>
          </div>
        </div>
      )}

      <div className="algorithm-selector">
        <select
          id="algorithm-select"
          value={selectedAlgorithm}
          onChange={handleChange}
          className="algorithm-select"
          disabled={isLoadingRecommendations}
        >
          {Object.entries(ALGORITHM_DESCRIPTIONS).map(([key, desc]) => (
            <option key={key} value={key}>{desc.label}</option>
          ))}
        </select>
      </div>
      
      <p className="algorithm-description">
        {ALGORITHM_DESCRIPTIONS[selectedAlgorithm].description}
      </p>

      {/* Toggle details */}
      <button 
        className="btn-details-toggle"
        onClick={() => setShowDetails(!showDetails)}
      >
        {showDetails ? '▲ Nascondi dettagli' : '▼ Mostra dettagli'}
      </button>

      {/* Details panel */}
      {showDetails && (
        <div className="algorithm-details-panel">
          <div className="detail-row">
            <span className="detail-label">Complessità:</span>
            <span className={`detail-value complexity-${details.complexity.toLowerCase()}`}>
              {details.complexity}
            </span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Tempo stimato:</span>
            <span className="detail-value">{details.timeEstimate}</span>
          </div>
          <div className="detail-row">
            <span className="detail-label">Fattori considerati:</span>
          </div>
          <ul className="features-list">
            {details.features.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>
          {elapsedTime > 0 && !isLoadingRecommendations && (
            <div className="detail-row last-run">
              <span className="detail-label">Ultima esecuzione:</span>
              <span className="detail-value">{(elapsedTime / 1000).toFixed(2)}s</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function Controls({
  settings,
  onSettingsChange,
  onLoadDemo,
  onExportRecommendations,
  onExportShortlist,
  isDataLoaded,
  selectedTeam,
  availableTeams,
  onTeamChange,
  selectedAlgorithm,
  onAlgorithmChange,
  isLoadingRecommendations = false,
}: ControlsProps) {
  const updateWeight = (key: keyof ScoringWeights, value: number) => {
    onSettingsChange({
      ...settings,
      weights: {
        ...settings.weights,
        [key]: value,
      },
    });
  };

  return (
    <div className="controls-panel">
      <div className="controls-section">
        <h3>📊 Dati</h3>
        <button className="btn btn-primary" onClick={onLoadDemo}>
          Carica Demo
        </button>
        
        {isDataLoaded && availableTeams.length > 0 && (
          <div className="team-selector">
            <label htmlFor="team-select">Squadra analizzata:</label>
            <select
              id="team-select"
              value={selectedTeam}
              onChange={(e) => onTeamChange(e.target.value)}
              className="team-select"
            >
              {availableTeams.map(team => (
                <option key={team} value={team}>{team}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {isDataLoaded && (
        <AlgorithmSelector
          selectedAlgorithm={selectedAlgorithm}
          onAlgorithmChange={onAlgorithmChange}
          isLoadingRecommendations={isLoadingRecommendations}
        />
      )}

      <div className="controls-section">
        <h3>💰 Budget</h3>
        <label>
          Crediti disponibili:
          <input
            type="number"
            value={settings.crediti}
            onChange={(e) => onSettingsChange({ ...settings, crediti: parseInt(e.target.value) || 0 })}
            min={0}
          />
        </label>
      </div>

      <div className="controls-section">
        <h3>⚙️ Opzioni</h3>
        <label>
          Max svincoli per ruolo: {settings.maxSvincoliPerRuolo}
          <input
            type="range"
            min={1}
            max={5}
            value={settings.maxSvincoliPerRuolo}
            onChange={(e) => onSettingsChange({ ...settings, maxSvincoliPerRuolo: parseInt(e.target.value) })}
          />
        </label>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={settings.keepGoalkeeperPackage}
            onChange={(e) => onSettingsChange({ ...settings, keepGoalkeeperPackage: e.target.checked })}
          />
          Proteggi pacchetto portieri
        </label>
      </div>

      <div className="controls-section">
        <h3>🎚️ Pesi Algoritmo</h3>
        <div className="weights-grid">
          <label>
            wFM: {settings.weights.wFM.toFixed(2)}
            <input
              type="range"
              min={0}
              max={2}
              step={0.1}
              value={settings.weights.wFM}
              onChange={(e) => updateWeight('wFM', parseFloat(e.target.value))}
            />
          </label>
          <label>
            wMV: {settings.weights.wMV.toFixed(2)}
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.weights.wMV}
              onChange={(e) => updateWeight('wMV', parseFloat(e.target.value))}
            />
          </label>
          <label>
            wQuot: {settings.weights.wQuot.toFixed(2)}
            <input
              type="range"
              min={0}
              max={0.1}
              step={0.01}
              value={settings.weights.wQuot}
              onChange={(e) => updateWeight('wQuot', parseFloat(e.target.value))}
            />
          </label>
          <label>
            wFVM: {settings.weights.wFVM.toFixed(3)}
            <input
              type="range"
              min={0}
              max={0.02}
              step={0.001}
              value={settings.weights.wFVM}
              onChange={(e) => updateWeight('wFVM', parseFloat(e.target.value))}
            />
          </label>
          <label>
            Penalty Low PGv: {settings.weights.penaltyLowPGv.toFixed(2)}
            <input
              type="range"
              min={0}
              max={3}
              step={0.1}
              value={settings.weights.penaltyLowPGv}
              onChange={(e) => updateWeight('penaltyLowPGv', parseFloat(e.target.value))}
            />
          </label>
          <label>
            Penalty Fuori Lista: {settings.weights.penaltyFuoriLista.toFixed(2)}
            <input
              type="range"
              min={0}
              max={5}
              step={0.5}
              value={settings.weights.penaltyFuoriLista}
              onChange={(e) => updateWeight('penaltyFuoriLista', parseFloat(e.target.value))}
            />
          </label>
        </div>
        <button
          className="btn btn-secondary"
          onClick={() => onSettingsChange({ ...settings, weights: DEFAULT_WEIGHTS })}
        >
          Reset Pesi
        </button>
      </div>

      {isDataLoaded && (
        <div className="controls-section">
          <h3>📥 Export</h3>
          <button className="btn btn-secondary" onClick={onExportRecommendations}>
            Export Raccomandazioni CSV
          </button>
          <button className="btn btn-secondary" onClick={onExportShortlist}>
            Export Shortlist 54 CSV
          </button>
        </div>
      )}
    </div>
  );
}
