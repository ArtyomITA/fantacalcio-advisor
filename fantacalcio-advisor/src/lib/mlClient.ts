/**
 * ML Client - Servizio per predizioni AI (ALGO 2)
 * 
 * In produzione, questo modulo chiamerebbe un endpoint API con un modello ML reale.
 * Per sviluppo, utilizza un mock basato su statistiche dei giocatori.
 */

import { Player, ScoredPlayer } from './types';

/**
 * Struttura della predizione ML per un singolo giocatore
 */
export interface MLPrediction {
  playerId: number;
  expectedPoints: number;      // Fantapunti attesi nelle prossime N giornate
  expectedModScore: number;    // Score modificatore atteso (per difensori)
  confidence: number;          // Confidenza della predizione (0-1)
  trend: 'up' | 'stable' | 'down';
}

/**
 * Cache delle predizioni per evitare chiamate ripetute
 */
let predictionCache: Map<number, MLPrediction> | null = null;
let cacheTimestamp: number = 0;
const CACHE_TTL = 5 * 60 * 1000; // 5 minuti

/**
 * Simula un modello ML per generare predizioni
 * In produzione: sostituire con chiamata API reale
 */
function generateMockPrediction(player: Player): MLPrediction {
  // Simulazione basata su statistiche reali del giocatore
  const baseFM = player.fm || 5.5;
  const baseMV = player.mv || 5.5;
  const pgv = player.pgv || 0;
  
  // Fattore di incertezza basato su partite giocate
  const uncertaintyFactor = pgv < 5 ? 0.3 : pgv < 10 ? 0.15 : 0.05;
  
  // Trend simulato basato su differenza FM-MV (se FM > MV = trend positivo)
  const fmMvDiff = baseFM - baseMV;
  const trend: 'up' | 'stable' | 'down' = 
    fmMvDiff > 0.3 ? 'up' : 
    fmMvDiff < -0.3 ? 'down' : 'stable';
  
  // Expected points con rumore gaussiano simulato
  const noise = (Math.random() - 0.5) * 2 * uncertaintyFactor;
  let expectedPoints = baseFM * (1 + noise);
  
  // Bonus per ruoli offensivi
  if (player.ruolo === 'A') {
    expectedPoints += 0.5 + Math.random() * 0.5;
  } else if (player.ruolo === 'C') {
    expectedPoints += 0.2 + Math.random() * 0.3;
  }
  
  // Expected mod score per difensori (contributo al modificatore difesa)
  let expectedModScore = 0;
  if (player.ruolo === 'D' || player.ruolo === 'P') {
    const cleanSheetProb = Math.min(0.35, baseMV / 20);
    expectedModScore = cleanSheetProb * 3 + (1 - cleanSheetProb) * 0.5;
  }
  
  // Confidenza basata su sample size e trend
  const confidence = Math.min(0.95, 0.5 + (pgv / 30) + (trend === 'stable' ? 0.1 : 0));
  
  return {
    playerId: player.id,
    expectedPoints: Math.max(0, expectedPoints),
    expectedModScore,
    confidence,
    trend,
  };
}

/**
 * Fetcha predizioni ML per una lista di giocatori
 * Simula latenza di rete per testing
 */
export async function fetchPredictions(
  players: Player[],
  simulateLatency: boolean = false
): Promise<Map<number, MLPrediction>> {
  // Controlla cache
  const now = Date.now();
  if (predictionCache && (now - cacheTimestamp) < CACHE_TTL) {
    console.log('[MLClient] Returning cached predictions');
    return predictionCache;
  }
  
  // Simula latenza di rete
  if (simulateLatency) {
    await new Promise(resolve => setTimeout(resolve, 500 + Math.random() * 500));
  }
  
  console.log(`[MLClient] Generating predictions for ${players.length} players`);
  
  // Genera predizioni mock
  const predictions = new Map<number, MLPrediction>();
  
  for (const player of players) {
    predictions.set(player.id, generateMockPrediction(player));
  }
  
  // Aggiorna cache
  predictionCache = predictions;
  cacheTimestamp = now;
  
  return predictions;
}

/**
 * Ottiene la predizione per un singolo giocatore
 */
export async function getPrediction(
  player: Player,
  allPredictions?: Map<number, MLPrediction>
): Promise<MLPrediction> {
  if (allPredictions && allPredictions.has(player.id)) {
    return allPredictions.get(player.id)!;
  }
  
  // Genera on-the-fly se non in cache
  return generateMockPrediction(player);
}

/**
 * Arricchisce uno ScoredPlayer con dati ML
 */
export function enrichWithMLPrediction(
  player: ScoredPlayer,
  prediction: MLPrediction
): ScoredPlayer {
  return {
    ...player,
    mlPrediction: prediction.expectedPoints,
    mlModScore: prediction.expectedModScore,
    // Usa expectedPoints come finalScore per ALGO 2
    finalScore: prediction.expectedPoints,
  };
}

/**
 * Arricchisce tutti i giocatori con predizioni ML
 */
export async function enrichAllWithMLPredictions(
  players: ScoredPlayer[],
  simulateLatency: boolean = false
): Promise<ScoredPlayer[]> {
  const predictions = await fetchPredictions(players, simulateLatency);
  
  return players.map(player => {
    const prediction = predictions.get(player.id);
    if (prediction) {
      return enrichWithMLPrediction(player, prediction);
    }
    return player;
  });
}

/**
 * Invalida la cache delle predizioni
 */
export function invalidatePredictionCache(): void {
  predictionCache = null;
  cacheTimestamp = 0;
  console.log('[MLClient] Cache invalidated');
}

/**
 * Esporta predizioni in formato JSON (per debug/analisi)
 */
export function exportPredictionsToJSON(predictions: Map<number, MLPrediction>): string {
  const obj: Record<number, MLPrediction> = {};
  predictions.forEach((pred, id) => {
    obj[id] = pred;
  });
  return JSON.stringify(obj, null, 2);
}
