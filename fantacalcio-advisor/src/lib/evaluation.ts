/**
 * Modulo di Valutazione Algoritmi - Fase 2
 * Strumenti per confrontare e testare i 4 algoritmi di raccomandazione
 */

import {
  Player,
  ScoredPlayer,
  Recommendation,
  AlgorithmType,
  ALGORITHM_DESCRIPTIONS,
  ScoringWeights,
  DEFAULT_WEIGHTS,
} from './types';
import { getRecommendations } from './reco';

// ============================================================================
// TIPI PER VALUTAZIONE
// ============================================================================

/**
 * Metriche di performance per un singolo algoritmo
 */
export interface AlgorithmMetrics {
  algorithmType: AlgorithmType;
  executionTimeMs: number;
  recommendationCount: number;
  avgDeltaScore: number;
  avgConfidence: number;
  roleDistribution: Record<'P' | 'D' | 'C' | 'A', number>;
  riskDistribution: Record<'low' | 'medium' | 'high' | 'unknown', number>;
  topRecommendations: Recommendation[];
  // Statistiche aggiuntive
  minDeltaScore: number;
  maxDeltaScore: number;
  stdDevDeltaScore: number;
  // Solo per ALGO3 (Monte Carlo)
  avgVariance?: number;
  avgProbability?: number;
}

/**
 * Risultato di confronto tra algoritmi
 */
export interface ComparisonResult {
  timestamp: Date;
  teamName: string;
  playerCount: number;
  svincolatiCount: number;
  metrics: Record<AlgorithmType, AlgorithmMetrics>;
  winner: AlgorithmType;
  winnerReason: string;
  overlaps: AlgorithmOverlap[];
}

/**
 * Sovrapposizione tra due algoritmi
 */
export interface AlgorithmOverlap {
  algo1: AlgorithmType;
  algo2: AlgorithmType;
  commonRecommendations: number;
  totalUnique: number;
  overlapPercentage: number;
}

/**
 * Mappa di punti reali per validazione (playerId -> punti effettivi)
 */
export type ActualPointsMap = Map<number, number>;

/**
 * Risultato della valutazione con dati reali
 */
export interface ValidationResult {
  algorithmType: AlgorithmType;
  predictedAvgScore: number;
  actualAvgScore: number;
  accuracy: number; // Quanto vicino era la predizione
  mae: number; // Mean Absolute Error
  recommendations: Array<{
    player: ScoredPlayer;
    predictedScore: number;
    actualScore: number;
    error: number;
  }>;
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Calcola la deviazione standard
 */
function calculateStdDev(values: number[]): number {
  if (values.length === 0) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const squareDiffs = values.map(v => Math.pow(v - mean, 2));
  return Math.sqrt(squareDiffs.reduce((a, b) => a + b, 0) / values.length);
}

/**
 * Timer per misurare tempo di esecuzione
 */
export function createTimer() {
  const start = performance.now();
  return {
    elapsed: () => performance.now() - start,
  };
}

// ============================================================================
// FUNZIONI DI VALUTAZIONE
// ============================================================================

/**
 * Calcola le metriche per un singolo algoritmo
 */
export function calculateAlgorithmMetrics(
  recommendations: Recommendation[],
  executionTimeMs: number,
  algorithmType: AlgorithmType
): AlgorithmMetrics {
  const deltaScores = recommendations.map(r => r.deltaScore);
  const confidences = recommendations.map(r => r.confidence ?? 0.5);
  
  // Distribuzione per ruolo
  const roleDistribution: Record<'P' | 'D' | 'C' | 'A', number> = { P: 0, D: 0, C: 0, A: 0 };
  recommendations.forEach(r => {
    roleDistribution[r.toRelease.ruolo]++;
  });
  
  // Distribuzione rischio
  const riskDistribution: Record<'low' | 'medium' | 'high' | 'unknown', number> = {
    low: 0, medium: 0, high: 0, unknown: 0
  };
  recommendations.forEach(r => {
    const risk = r.riskLevel ?? 'unknown';
    riskDistribution[risk]++;
  });
  
  // Calcola metriche Monte Carlo (solo per ALGO3)
  let avgVariance: number | undefined;
  let avgProbability: number | undefined;
  
  if (algorithmType === AlgorithmType.ALGO3_SIM) {
    const variances = recommendations
      .filter(r => r.toRelease.simVariance !== undefined)
      .map(r => r.toRelease.simVariance!);
    const probs = recommendations
      .filter(r => r.confidence !== undefined)
      .map(r => r.confidence!);
    
    if (variances.length > 0) {
      avgVariance = variances.reduce((a, b) => a + b, 0) / variances.length;
    }
    if (probs.length > 0) {
      avgProbability = probs.reduce((a, b) => a + b, 0) / probs.length;
    }
  }
  
  return {
    algorithmType,
    executionTimeMs,
    recommendationCount: recommendations.length,
    avgDeltaScore: deltaScores.length > 0 
      ? deltaScores.reduce((a, b) => a + b, 0) / deltaScores.length 
      : 0,
    avgConfidence: confidences.length > 0 
      ? confidences.reduce((a, b) => a + b, 0) / confidences.length 
      : 0,
    roleDistribution,
    riskDistribution,
    topRecommendations: recommendations.slice(0, 5),
    minDeltaScore: deltaScores.length > 0 ? Math.min(...deltaScores) : 0,
    maxDeltaScore: deltaScores.length > 0 ? Math.max(...deltaScores) : 0,
    stdDevDeltaScore: calculateStdDev(deltaScores),
    avgVariance,
    avgProbability,
  };
}

/**
 * Calcola sovrapposizione tra due set di raccomandazioni
 */
export function calculateOverlap(
  recs1: Recommendation[],
  recs2: Recommendation[],
  algo1: AlgorithmType,
  algo2: AlgorithmType
): AlgorithmOverlap {
  // Estrai ID giocatori consigliati (top replacement per ogni raccomandazione)
  const ids1 = new Set(recs1.map(r => r.replacements[0]?.id).filter(Boolean));
  const ids2 = new Set(recs2.map(r => r.replacements[0]?.id).filter(Boolean));
  
  // Conta intersezione
  let common = 0;
  ids1.forEach(id => {
    if (ids2.has(id)) common++;
  });
  
  const totalUnique = ids1.size + ids2.size - common;
  
  return {
    algo1,
    algo2,
    commonRecommendations: common,
    totalUnique,
    overlapPercentage: totalUnique > 0 ? (common / totalUnique) * 100 : 0,
  };
}

/**
 * Confronta raccomandazioni tra due algoritmi
 */
export function compareRecommendations(
  recs1: Recommendation[],
  recs2: Recommendation[]
): {
  commonPlayers: ScoredPlayer[];
  onlyIn1: ScoredPlayer[];
  onlyIn2: ScoredPlayer[];
} {
  const players1 = recs1.flatMap(r => [r.toRelease, ...r.replacements]);
  const players2 = recs2.flatMap(r => [r.toRelease, ...r.replacements]);
  
  const ids1 = new Set(players1.map(p => p.id));
  const ids2 = new Set(players2.map(p => p.id));
  
  const commonPlayers = players1.filter(p => ids2.has(p.id));
  const onlyIn1 = players1.filter(p => !ids2.has(p.id));
  const onlyIn2 = players2.filter(p => !ids1.has(p.id));
  
  return { commonPlayers, onlyIn1, onlyIn2 };
}

/**
 * Calcola score medio delle raccomandazioni usando punti reali
 */
export function computeAverageScore(
  recommendations: Recommendation[],
  actualPointsMap: ActualPointsMap
): number {
  const scores: number[] = [];
  
  recommendations.forEach(rec => {
    const topReplacement = rec.replacements[0];
    if (topReplacement && actualPointsMap.has(topReplacement.id)) {
      scores.push(actualPointsMap.get(topReplacement.id)!);
    }
  });
  
  return scores.length > 0 
    ? scores.reduce((a, b) => a + b, 0) / scores.length 
    : 0;
}

/**
 * Valida le predizioni dell'algoritmo contro dati reali
 */
export function validateAgainstActual(
  recommendations: Recommendation[],
  actualPointsMap: ActualPointsMap,
  algorithmType: AlgorithmType
): ValidationResult {
  const results: ValidationResult['recommendations'] = [];
  
  recommendations.forEach(rec => {
    const player = rec.replacements[0];
    if (player && actualPointsMap.has(player.id)) {
      const predictedScore = player.mlPrediction ?? player.finalScore;
      const actualScore = actualPointsMap.get(player.id)!;
      results.push({
        player,
        predictedScore,
        actualScore,
        error: Math.abs(predictedScore - actualScore),
      });
    }
  });
  
  const predictedAvg = results.length > 0 
    ? results.reduce((sum, r) => sum + r.predictedScore, 0) / results.length 
    : 0;
  const actualAvg = results.length > 0 
    ? results.reduce((sum, r) => sum + r.actualScore, 0) / results.length 
    : 0;
  const mae = results.length > 0 
    ? results.reduce((sum, r) => sum + r.error, 0) / results.length 
    : 0;
  
  return {
    algorithmType,
    predictedAvgScore: predictedAvg,
    actualAvgScore: actualAvg,
    accuracy: actualAvg > 0 ? 1 - (mae / actualAvg) : 0,
    mae,
    recommendations: results,
  };
}

/**
 * Conta distribuzione per ruolo nei top N
 */
export function countRoleDistributionInTopN(
  recommendations: Recommendation[],
  topN: number = 10
): Record<'P' | 'D' | 'C' | 'A', number> {
  const distribution: Record<'P' | 'D' | 'C' | 'A', number> = { P: 0, D: 0, C: 0, A: 0 };
  
  recommendations.slice(0, topN).forEach(rec => {
    const topReplacement = rec.replacements[0];
    if (topReplacement) {
      distribution[topReplacement.ruolo]++;
    }
  });
  
  return distribution;
}

// ============================================================================
// FUNZIONE PRINCIPALE: ESEGUI TEST COMPARATIVO
// ============================================================================

/**
 * Esegue test comparativo di tutti gli algoritmi
 */
export async function runAlgorithmComparison(
  teamPlayers: Player[],
  svincolati: Player[],
  teamName: string,
  options: {
    maxPerRole?: number;
    keepGoalkeeperPackage?: boolean;
    weights?: ScoringWeights;
    logToConsole?: boolean;
  } = {}
): Promise<ComparisonResult> {
  const {
    maxPerRole = 3,
    keepGoalkeeperPackage = true,
    weights = DEFAULT_WEIGHTS,
    logToConsole = true,
  } = options;
  
  const algorithms = [
    AlgorithmType.NO_ALGO,
    AlgorithmType.ALGO1_ADVANCED,
    AlgorithmType.ALGO2_ML,
    AlgorithmType.ALGO3_SIM,
  ];
  
  const metrics: Record<AlgorithmType, AlgorithmMetrics> = {} as any;
  const allRecommendations: Record<AlgorithmType, Recommendation[]> = {} as any;
  
  if (logToConsole) {
    console.log('='.repeat(60));
    console.log('🧪 MODALITÀ TEST ALGORITMI');
    console.log('='.repeat(60));
    console.log(`Team: ${teamName}`);
    console.log(`Giocatori rosa: ${teamPlayers.length}`);
    console.log(`Svincolati: ${svincolati.length}`);
    console.log('-'.repeat(60));
  }
  
  // Esegui ogni algoritmo e misura tempo
  for (const algo of algorithms) {
    const timer = createTimer();
    
    if (logToConsole) {
      console.time(`⏱️ ${ALGORITHM_DESCRIPTIONS[algo].label}`);
    }
    
    const recs = await getRecommendations(teamPlayers, svincolati, algo, {
      maxPerRole,
      keepGoalkeeperPackage,
      weights,
    });
    
    const elapsed = timer.elapsed();
    
    if (logToConsole) {
      console.timeEnd(`⏱️ ${ALGORITHM_DESCRIPTIONS[algo].label}`);
    }
    
    allRecommendations[algo] = recs;
    metrics[algo] = calculateAlgorithmMetrics(recs, elapsed, algo);
    
    if (logToConsole) {
      console.log(`   📊 Raccomandazioni: ${recs.length}`);
      console.log(`   📈 Delta Score medio: ${metrics[algo].avgDeltaScore.toFixed(2)}`);
      console.log(`   🎯 Confidence media: ${(metrics[algo].avgConfidence * 100).toFixed(0)}%`);
      console.log('');
    }
  }
  
  // Calcola sovrapposizioni
  const overlaps: AlgorithmOverlap[] = [];
  for (let i = 0; i < algorithms.length; i++) {
    for (let j = i + 1; j < algorithms.length; j++) {
      const overlap = calculateOverlap(
        allRecommendations[algorithms[i]],
        allRecommendations[algorithms[j]],
        algorithms[i],
        algorithms[j]
      );
      overlaps.push(overlap);
    }
  }
  
  // Determina vincitore (algoritmo con miglior delta score medio)
  let winner = AlgorithmType.NO_ALGO;
  let bestScore = -Infinity;
  
  algorithms.forEach(algo => {
    if (metrics[algo].avgDeltaScore > bestScore) {
      bestScore = metrics[algo].avgDeltaScore;
      winner = algo;
    }
  });
  
  const winnerReason = `Miglior delta score medio: ${bestScore.toFixed(2)}`;
  
  if (logToConsole) {
    console.log('='.repeat(60));
    console.log(`🏆 VINCITORE: ${ALGORITHM_DESCRIPTIONS[winner].label}`);
    console.log(`   ${winnerReason}`);
    console.log('='.repeat(60));
    
    // Log sovrapposizioni
    console.log('\n📊 SOVRAPPOSIZIONI TRA ALGORITMI:');
    overlaps.forEach(o => {
      console.log(`   ${ALGORITHM_DESCRIPTIONS[o.algo1].label} ↔ ${ALGORITHM_DESCRIPTIONS[o.algo2].label}: ${o.overlapPercentage.toFixed(1)}% (${o.commonRecommendations}/${o.totalUnique})`);
    });
  }
  
  return {
    timestamp: new Date(),
    teamName,
    playerCount: teamPlayers.length,
    svincolatiCount: svincolati.length,
    metrics,
    winner,
    winnerReason,
    overlaps,
  };
}

// ============================================================================
// ENSEMBLE ALGORITHM
// ============================================================================

/**
 * Combina raccomandazioni da più algoritmi (ensemble)
 */
export function createEnsembleRecommendations(
  allRecommendations: Record<AlgorithmType, Recommendation[]>,
  weights: Partial<Record<AlgorithmType, number>> = {
    [AlgorithmType.NO_ALGO]: 0.15,
    [AlgorithmType.ALGO1_ADVANCED]: 0.25,
    [AlgorithmType.ALGO2_ML]: 0.35,
    [AlgorithmType.ALGO3_SIM]: 0.25,
    [AlgorithmType.ALGO4_ENSEMBLE]: 0, // L'ensemble non ha peso su se stesso
  }
): Recommendation[] {
  // Raccogli tutti i giocatori consigliati con i loro score ponderati
  const playerScores = new Map<number, {
    player: ScoredPlayer;
    weightedScore: number;
    algorithmCount: number;
    algorithms: AlgorithmType[];
    originalRec: Recommendation;
  }>();
  
  Object.entries(allRecommendations).forEach(([algo, recs]) => {
    const algoType = algo as AlgorithmType;
    const weight = weights[algoType] ?? 0;
    
    recs.forEach(rec => {
      const replacement = rec.replacements[0];
      if (!replacement) return;
      
      const existing = playerScores.get(replacement.id);
      if (existing) {
        existing.weightedScore += rec.deltaScore * weight;
        existing.algorithmCount++;
        existing.algorithms.push(algoType);
      } else {
        playerScores.set(replacement.id, {
          player: replacement,
          weightedScore: rec.deltaScore * weight,
          algorithmCount: 1,
          algorithms: [algoType],
          originalRec: rec,
        });
      }
    });
  });
  
  // Ordina per score ponderato + bonus per consenso
  const sorted = Array.from(playerScores.values())
    .map(entry => ({
      ...entry,
      // Bonus del 20% per ogni algoritmo aggiuntivo che lo consiglia
      finalScore: entry.weightedScore * (1 + 0.2 * (entry.algorithmCount - 1)),
    }))
    .sort((a, b) => b.finalScore - a.finalScore);
  
  // Converti in Recommendation[]
  return sorted.slice(0, 15).map(entry => ({
    ...entry.originalRec,
    algorithmType: AlgorithmType.NO_ALGO, // Sarà sovrascritto come "ENSEMBLE"
    confidence: entry.algorithmCount / 4, // Più algoritmi concordano = più confidence
    notes: `🔥 Consigliato da ${entry.algorithmCount} algoritmi: ${entry.algorithms.map(a => ALGORITHM_DESCRIPTIONS[a].label.split('–')[0].trim()).join(', ')}`,
  }));
}

// ============================================================================
// LOGGING UTILITIES
// ============================================================================

/**
 * Log dettagliato per debug (solo in test mode)
 */
export function logDetailedRecommendation(
  rec: Recommendation,
  testMode: boolean = true
): void {
  if (!testMode) return;
  
  const replacement = rec.replacements[0];
  if (!replacement) return;
  
  console.group(`📋 ${rec.toRelease.nome} → ${replacement.nome}`);
  console.log(`Ruolo: ${rec.toRelease.ruolo}`);
  console.log(`Delta Score: ${rec.deltaScore.toFixed(2)}`);
  console.log(`Algoritmo: ${rec.algorithmType ?? 'N/A'}`);
  
  if (rec.confidence !== undefined) {
    console.log(`Confidence: ${(rec.confidence * 100).toFixed(0)}%`);
  }
  if (rec.riskLevel) {
    console.log(`Rischio: ${rec.riskLevel}`);
  }
  if (rec.notes) {
    console.log(`Note: ${rec.notes}`);
  }
  
  // Componenti score (se disponibili)
  console.log('Score Components:');
  console.log(`  Base Score: ${replacement.score.toFixed(2)}`);
  console.log(`  Final Score: ${replacement.finalScore.toFixed(2)}`);
  if (replacement.mlPrediction !== undefined) {
    console.log(`  ML Prediction: ${replacement.mlPrediction.toFixed(2)}`);
  }
  if (replacement.simExpectedPoints !== undefined) {
    console.log(`  Sim Expected: ${replacement.simExpectedPoints.toFixed(2)}`);
  }
  
  console.groupEnd();
}

/**
 * Genera report testuale del confronto
 */
export function generateComparisonReport(result: ComparisonResult): string {
  const lines: string[] = [];
  
  lines.push('═'.repeat(60));
  lines.push('📊 REPORT CONFRONTO ALGORITMI');
  lines.push('═'.repeat(60));
  lines.push(`Data: ${result.timestamp.toLocaleString()}`);
  lines.push(`Team: ${result.teamName}`);
  lines.push(`Rosa: ${result.playerCount} giocatori | Svincolati: ${result.svincolatiCount}`);
  lines.push('');
  
  // Tabella metriche
  lines.push('┌' + '─'.repeat(58) + '┐');
  lines.push('│ ALGORITMO                    │ TEMPO  │ DELTA │ CONF  │');
  lines.push('├' + '─'.repeat(58) + '┤');
  
  Object.values(result.metrics).forEach(m => {
    const name = ALGORITHM_DESCRIPTIONS[m.algorithmType].label.padEnd(28);
    const time = `${m.executionTimeMs.toFixed(0)}ms`.padStart(6);
    const delta = m.avgDeltaScore.toFixed(2).padStart(5);
    const conf = `${(m.avgConfidence * 100).toFixed(0)}%`.padStart(5);
    lines.push(`│ ${name} │ ${time} │ ${delta} │ ${conf} │`);
  });
  
  lines.push('└' + '─'.repeat(58) + '┘');
  lines.push('');
  
  // Vincitore
  lines.push(`🏆 VINCITORE: ${ALGORITHM_DESCRIPTIONS[result.winner].label}`);
  lines.push(`   ${result.winnerReason}`);
  lines.push('');
  
  // Sovrapposizioni
  lines.push('📈 SOVRAPPOSIZIONI:');
  result.overlaps.forEach(o => {
    const label1 = ALGORITHM_DESCRIPTIONS[o.algo1].label.split('–')[0].trim();
    const label2 = ALGORITHM_DESCRIPTIONS[o.algo2].label.split('–')[0].trim();
    lines.push(`   ${label1} ↔ ${label2}: ${o.overlapPercentage.toFixed(1)}%`);
  });
  
  return lines.join('\n');
}

// ============================================================================
// EXPORT
// ============================================================================

export { AlgorithmType };
