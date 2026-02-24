// Modello dati principale
export interface Player {
  id: number;
  nome: string;
  squadra: string;
  ruolo: 'P' | 'D' | 'C' | 'A';
  mantra: string;
  fuoriLista: boolean;
  under: number | null;
  pgv: number;
  mv: number;
  fm: number;
  quot: number;
  fvm: number;
  costo: number;
  owner: string;
  // Campi opzionali per statistiche avanzate (ALGO 1)
  xG?: number;           // Expected Goals
  xA?: number;           // Expected Assists
  passaggiChiave?: number;
  recuperi?: number;
  percentualeVotiSopra6?: number;  // % partite con voto >= 6
  varianzaVoti?: number;           // Varianza dei voti
  probabilitaTitolarita?: number;  // Probabilità di giocare titolare (0-1)
  difficoltaCalendario?: number;   // Difficoltà prossime partite (0-1, 0=facile)
}

/**
 * Tipi di algoritmo disponibili per il recommendation engine
 */
export enum AlgorithmType {
  NO_ALGO = 'NO_ALGO',
  ALGO1_ADVANCED = 'ALGO1_ADVANCED',
  ALGO2_ML = 'ALGO2_ML',
  ALGO3_SIM = 'ALGO3_SIM',
  ALGO4_ENSEMBLE = 'ALGO4_ENSEMBLE',
}

/**
 * Descrizione degli algoritmi per UI
 */
export const ALGORITHM_DESCRIPTIONS: Record<AlgorithmType, { label: string; description: string }> = {
  [AlgorithmType.NO_ALGO]: {
    label: 'No Algo (Base)',
    description: 'Calcolo lineare base con FM, MV, QUOT, FVM e penalità standard',
  },
  [AlgorithmType.ALGO1_ADVANCED]: {
    label: 'Algo 1 – Score Avanzato',
    description: 'Integra xG, xA, costanza difensori, probabilità titolarità e calendario',
  },
  [AlgorithmType.ALGO2_ML]: {
    label: 'Algo 2 – AI Predittivo',
    description: 'Predizioni ML sui fantapunti futuri con modello AI',
  },
  [AlgorithmType.ALGO3_SIM]: {
    label: 'Algo 3 – Ottimizzazione',
    description: 'Simulazione Monte Carlo con ottimizzazione combinatoria degli scambi',
  },
  [AlgorithmType.ALGO4_ENSEMBLE]: {
    label: 'Algo 4 – Ensemble',
    description: 'Combina tutti gli algoritmi pesando i risultati. Evidenzia consenso.',
  },
};

export interface RosePlayer {
  fantaSquadra: string;
  ruolo: 'P' | 'D' | 'C' | 'A';
  calciatore: string;
  squadra: string;
  costo: number;
}

export interface ScoringWeights {
  wFM: number;
  wMV: number;
  wQuot: number;
  wFVM: number;
  penaltyLowPGv: number;
  penaltyFuoriLista: number;
}

export interface ScoredPlayer extends Player {
  score: number;
  finalScore: number;
  penalties: {
    lowPGv: number;
    fuoriLista: number;
  };
  // Campi aggiuntivi per algoritmi avanzati
  advancedScore?: number;        // Score da ALGO 1
  mlPrediction?: number;         // Predizione ML da ALGO 2
  mlModScore?: number;           // Score modificatore per difensori (ALGO 2)
  simExpectedPoints?: number;    // Punti attesi da simulazione (ALGO 3)
  simVariance?: number;          // Varianza punti (ALGO 3)
  simConfidenceInterval?: [number, number]; // Intervallo confidenza (ALGO 3)
}

export interface Recommendation {
  toRelease: ScoredPlayer;
  replacements: ScoredPlayer[];
  deltaScore: number;
  // Campi aggiuntivi per algoritmi avanzati
  algorithmType?: AlgorithmType;
  confidence?: number;           // Confidenza della raccomandazione (0-1)
  expectedImprovement?: number;  // Miglioramento atteso in fantapunti
  riskLevel?: 'low' | 'medium' | 'high';
  notes?: string;                // Note aggiuntive (es. "rischio basso")
}

/**
 * Configurazione pesi per ALGO 1 Advanced
 */
export interface AdvancedScoringWeights extends ScoringWeights {
  wXG: number;           // Peso Expected Goals
  wXA: number;           // Peso Expected Assists
  wPassaggi: number;     // Peso passaggi chiave
  wRecuperi: number;     // Peso recuperi
  wCostanza: number;     // Bonus costanza difensori
  wTitolarita: number;   // Peso probabilità titolarità
  wCalendario: number;   // Peso difficoltà calendario
}

/**
 * Risultato di una simulazione Monte Carlo (ALGO 3)
 */
export interface SimulationResult {
  swap: {
    toRelease: ScoredPlayer;
    toAcquire: ScoredPlayer;
  };
  expectedPoints: number;
  variance: number;
  minPoints: number;
  maxPoints: number;
  percentile25: number;
  percentile75: number;
  probability: number;    // Probabilità di miglioramento
  riskLevel: 'low' | 'medium' | 'high';
}

/**
 * Configurazione per ALGO 3 Simulation
 */
export interface SimulationConfig {
  iterations: number;       // Numero simulazioni Monte Carlo (default: 1000)
  maxSwaps: number;         // Numero max scambi da valutare (default: 2)
  topCandidates: number;    // Top N candidati da considerare per ruolo
  confidenceLevel: number;  // Livello confidenza (es. 0.95)
}

export interface AppSettings {
  crediti: number;
  maxSvincoliPerRuolo: number;
  keepGoalkeeperPackage: boolean;
  weights: ScoringWeights;
}

export const DEFAULT_WEIGHTS: ScoringWeights = {
  wFM: 1.0,
  wMV: 0.15,
  wQuot: 0.03,
  wFVM: 0.005,
  penaltyLowPGv: 1.2,
  penaltyFuoriLista: 2.0,
};

export const DEFAULT_ADVANCED_WEIGHTS: AdvancedScoringWeights = {
  ...DEFAULT_WEIGHTS,
  wXG: 0.10,
  wXA: 0.10,
  wPassaggi: 0.02,
  wRecuperi: 0.02,
  wCostanza: 0.50,      // Bonus per difensori costanti
  wTitolarita: 0.30,    // Malus per bassa titolarità
  wCalendario: 0.15,    // Impatto calendario
};

export const DEFAULT_SETTINGS: AppSettings = {
  crediti: 0,
  maxSvincoliPerRuolo: 3,
  keepGoalkeeperPackage: true,
  weights: DEFAULT_WEIGHTS,
};

// ========================================
// LEAGUE MANAGEMENT TYPES
// ========================================

/**
 * Identificatore univoco per un campionato
 */
export type LeagueId = string;

/**
 * Metadati di un campionato
 */
export interface League {
  id: LeagueId;
  name: string;
  createdAt: number;
  updatedAt: number;
  sourceMeta?: {
    calciatoriHash?: string;
    svincolatiHash?: string;
    roseHash?: string;
  };
}

/**
 * Dati completi di un campionato
 */
export interface LeagueData {
  leagueId: LeagueId;
  calciatori: Player[];
  rose: RosePlayer[];
  merged: Player[];
  svincolati: Player[];
  removedFreeAgents: Record<string, boolean>;
}

/**
 * Stato persistito in localStorage
 */
export interface LeagueStoreState {
  leagues: League[];
  leagueDataMap: Record<LeagueId, LeagueData>;
  activeLeagueId: LeagueId | null;
}
