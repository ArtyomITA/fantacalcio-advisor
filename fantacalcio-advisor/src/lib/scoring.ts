/**
 * Sistema di scoring per valutazione giocatori
 * Include: NO_ALGO (base), ALGO 1 (Advanced), supporto per ALGO 2 e 3
 */

import { 
  Player, 
  ScoredPlayer, 
  ScoringWeights, 
  DEFAULT_WEIGHTS,
  AdvancedScoringWeights,
  DEFAULT_ADVANCED_WEIGHTS,
  AlgorithmType
} from './types';

/**
 * Clamp un valore tra min e max
 */
function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Calcola lo score base di un giocatore
 */
export function calculateBaseScore(player: Player, weights: ScoringWeights = DEFAULT_WEIGHTS): number {
  return (
    player.fm * weights.wFM +
    player.mv * weights.wMV +
    player.quot * weights.wQuot +
    player.fvm * weights.wFVM
  );
}

/**
 * Calcola la penalità per PGv basso (poche partite giocate = incertezza)
 */
export function calculateLowPGvPenalty(pgv: number, weights: ScoringWeights = DEFAULT_WEIGHTS): number {
  if (pgv >= 5) return 0;
  return clamp((5 - pgv) / 5, 0, 1) * weights.penaltyLowPGv;
}

/**
 * Calcola la penalità per fuori lista
 */
export function calculateFuoriListaPenalty(fuoriLista: boolean, weights: ScoringWeights = DEFAULT_WEIGHTS): number {
  return fuoriLista ? weights.penaltyFuoriLista : 0;
}

/**
 * Calcola lo score finale di un giocatore
 */
export function calculateFinalScore(player: Player, weights: ScoringWeights = DEFAULT_WEIGHTS): ScoredPlayer {
  const baseScore = calculateBaseScore(player, weights);
  const lowPGvPenalty = calculateLowPGvPenalty(player.pgv, weights);
  const fuoriListaPenalty = calculateFuoriListaPenalty(player.fuoriLista, weights);
  
  const finalScore = baseScore - lowPGvPenalty - fuoriListaPenalty;
  
  return {
    ...player,
    score: baseScore,
    finalScore,
    penalties: {
      lowPGv: lowPGvPenalty,
      fuoriLista: fuoriListaPenalty,
    },
  };
}

/**
 * Calcola lo score per tutti i giocatori
 */
export function scoreAllPlayers(players: Player[], weights: ScoringWeights = DEFAULT_WEIGHTS): ScoredPlayer[] {
  return players.map(p => calculateFinalScore(p, weights));
}

/**
 * Ordina giocatori per score finale (decrescente)
 */
export function sortByScore(players: ScoredPlayer[], ascending = false): ScoredPlayer[] {
  return [...players].sort((a, b) => ascending ? a.finalScore - b.finalScore : b.finalScore - a.finalScore);
}

/**
 * Ordina giocatori per una proprietà specifica
 */
export function sortByProperty<K extends keyof ScoredPlayer>(
  players: ScoredPlayer[],
  property: K,
  ascending = false
): ScoredPlayer[] {
  return [...players].sort((a, b) => {
    const aVal = a[property];
    const bVal = b[property];
    
    if (typeof aVal === 'number' && typeof bVal === 'number') {
      return ascending ? aVal - bVal : bVal - aVal;
    }
    
    if (typeof aVal === 'string' && typeof bVal === 'string') {
      return ascending ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
    }
    
    return 0;
  });
}

/**
 * Filtra giocatori per ruolo
 */
export function filterByRuolo(players: ScoredPlayer[], ruolo: 'P' | 'D' | 'C' | 'A' | 'all'): ScoredPlayer[] {
  if (ruolo === 'all') return players;
  return players.filter(p => p.ruolo === ruolo);
}

/**
 * Filtra giocatori per squadra
 */
export function filterBySquadra(players: ScoredPlayer[], squadra: string): ScoredPlayer[] {
  if (!squadra || squadra === 'all') return players;
  return players.filter(p => p.squadra === squadra);
}

/**
 * Filtra giocatori con PGv > 0
 */
export function filterByPGv(players: ScoredPlayer[], minPGv = 0): ScoredPlayer[] {
  return players.filter(p => p.pgv >= minPGv);
}

/**
 * Filtra escludendo fuori lista
 */
export function excludeFuoriLista(players: ScoredPlayer[]): ScoredPlayer[] {
  return players.filter(p => !p.fuoriLista);
}

/**
 * Ottieni lista unica di squadre
 */
export function getUniqueSquadre(players: Player[]): string[] {
  const squadre = new Set(players.map(p => p.squadra).filter(s => s));
  return Array.from(squadre).sort();
}

/**
 * Ottieni lista unica di owner (FantaSquadre) non vuoti
 */
export function getUniqueOwners(players: Player[]): string[] {
  const owners = new Set(players.map(p => p.owner).filter(o => o && o.trim() !== ''));
  return Array.from(owners).sort();
}

/**
 * Filtra giocatori per ricerca testuale (nome, squadra, mantra)
 */
export function filterBySearch(players: ScoredPlayer[], search: string): ScoredPlayer[] {
  const term = search.trim().toLowerCase();
  if (!term) return players;
  return players.filter(p =>
    p.nome.toLowerCase().includes(term) ||
    p.squadra.toLowerCase().includes(term) ||
    p.mantra.toLowerCase().includes(term)
  );
}

/**
 * Filtra giocatori con score sotto soglia
 */
export function filterByMaxScore(players: ScoredPlayer[], maxScore: number): ScoredPlayer[] {
  return players.filter(p => p.finalScore <= maxScore);
}

// ============================================================================
// ALGO 1 - SCORE AVANZATO
// ============================================================================

/**
 * Calcola il bonus costanza per difensori/portieri
 * Basato sulla percentuale di partite con voto >= 6
 */
export function calculateCostanzaBonus(
  player: Player, 
  weights: AdvancedScoringWeights = DEFAULT_ADVANCED_WEIGHTS
): number {
  // Solo per portieri e difensori
  if (player.ruolo !== 'P' && player.ruolo !== 'D') return 0;
  
  const percentuale = player.percentualeVotiSopra6 ?? 0;
  
  // Bonus pieno se > 80% voti sopra 6
  if (percentuale > 0.8) {
    return weights.wCostanza;
  }
  // Bonus parziale proporzionale
  return percentuale * weights.wCostanza * 0.5;
}

/**
 * Calcola la penalità per bassa probabilità di titolarità
 */
export function calculateTitolaritaPenalty(
  player: Player,
  weights: AdvancedScoringWeights = DEFAULT_ADVANCED_WEIGHTS
): number {
  const prob = player.probabilitaTitolarita ?? 0.5; // default 50%
  
  if (prob >= 0.7) return 0; // Titolare fisso
  if (prob >= 0.5) return weights.wTitolarita * 0.3; // Leggera penalità
  return weights.wTitolarita * (1 - prob); // Penalità proporzionale
}

/**
 * Calcola l'impatto del calendario sullo score
 * Difficoltà bassa = boost, alta = malus
 */
export function calculateCalendarioImpact(
  player: Player,
  weights: AdvancedScoringWeights = DEFAULT_ADVANCED_WEIGHTS
): number {
  const difficolta = player.difficoltaCalendario ?? 0.5; // default neutro
  
  // Scala da -wCalendario (calendario ostico) a +wCalendario (calendario facile)
  return (0.5 - difficolta) * weights.wCalendario * 2;
}

/**
 * ALGO 1: Calcola score avanzato con statistiche extra
 * Integra xG, xA, costanza difensori, titolarità e calendario
 */
export function calculateAdvancedScore(
  player: Player,
  weights: AdvancedScoringWeights = DEFAULT_ADVANCED_WEIGHTS
): ScoredPlayer {
  // Score base (come NO_ALGO)
  const baseScore = calculateBaseScore(player, weights);
  
  // Componenti avanzate
  const xGContrib = (player.xG ?? 0) * weights.wXG;
  const xAContrib = (player.xA ?? 0) * weights.wXA;
  const passaggiContrib = (player.passaggiChiave ?? 0) * weights.wPassaggi;
  const recuperiContrib = (player.recuperi ?? 0) * weights.wRecuperi;
  
  // Bonus costanza per difensori
  const costanzaBonus = calculateCostanzaBonus(player, weights);
  
  // Penalità titolarità
  const titolaritaPenalty = calculateTitolaritaPenalty(player, weights);
  
  // Impatto calendario
  const calendarioImpact = calculateCalendarioImpact(player, weights);
  
  // Penalità standard
  const lowPGvPenalty = calculateLowPGvPenalty(player.pgv, weights);
  const fuoriListaPenalty = calculateFuoriListaPenalty(player.fuoriLista, weights);
  
  // Score avanzato totale
  const advancedScore = baseScore + xGContrib + xAContrib + passaggiContrib + 
                        recuperiContrib + costanzaBonus + calendarioImpact;
  
  const finalScore = advancedScore - lowPGvPenalty - fuoriListaPenalty - titolaritaPenalty;
  
  return {
    ...player,
    score: baseScore,
    finalScore,
    advancedScore,
    penalties: {
      lowPGv: lowPGvPenalty,
      fuoriLista: fuoriListaPenalty,
    },
  };
}

/**
 * Calcola score con ALGO 1 per tutti i giocatori
 */
export function scoreAllPlayersAdvanced(
  players: Player[], 
  weights: AdvancedScoringWeights = DEFAULT_ADVANCED_WEIGHTS
): ScoredPlayer[] {
  return players.map(p => calculateAdvancedScore(p, weights));
}

// ============================================================================
// UTILITY: Scoring generico basato su algoritmo
// ============================================================================

/**
 * Calcola score per un giocatore in base all'algoritmo selezionato
 * NOTA: Per ALGO 2 e 3, lo score viene arricchito in reco.ts
 */
export function calculateScoreByAlgorithm(
  player: Player,
  algorithmType: AlgorithmType,
  weights: ScoringWeights = DEFAULT_WEIGHTS,
  advancedWeights: AdvancedScoringWeights = DEFAULT_ADVANCED_WEIGHTS
): ScoredPlayer {
  switch (algorithmType) {
    case AlgorithmType.ALGO1_ADVANCED:
      return calculateAdvancedScore(player, advancedWeights);
    
    case AlgorithmType.ALGO2_ML:
    case AlgorithmType.ALGO3_SIM:
      // Per ML e SIM, usiamo score base; i valori ML/SIM vengono aggiunti dopo
      return calculateFinalScore(player, weights);
    
    case AlgorithmType.NO_ALGO:
    default:
      return calculateFinalScore(player, weights);
  }
}

/**
 * Calcola score per tutti i giocatori in base all'algoritmo
 */
export function scoreAllPlayersByAlgorithm(
  players: Player[],
  algorithmType: AlgorithmType,
  weights: ScoringWeights = DEFAULT_WEIGHTS,
  advancedWeights: AdvancedScoringWeights = DEFAULT_ADVANCED_WEIGHTS
): ScoredPlayer[] {
  return players.map(p => calculateScoreByAlgorithm(p, algorithmType, weights, advancedWeights));
}
