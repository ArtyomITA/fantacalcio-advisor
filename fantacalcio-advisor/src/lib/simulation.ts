/**
 * Simulation Engine - ALGO 3: Ottimizzazione & Simulazione Monte Carlo
 * 
 * Questo modulo implementa:
 * 1. Generazione combinatoria di swap possibili
 * 2. Simulazione Monte Carlo per valutare distribuzione punti
 * 3. Ottimizzazione con vincoli di ruolo e budget
 */

import { 
  Player, 
  ScoredPlayer, 
  SimulationResult, 
  SimulationConfig,
  ScoringWeights,
  DEFAULT_WEIGHTS
} from './types';
import { sortByScore, filterByRuolo, excludeFuoriLista } from './scoring';

// Re-export per comodità
export type { SimulationResult, SimulationConfig };

/**
 * Configurazione default per la simulazione
 */
export const DEFAULT_SIM_CONFIG: SimulationConfig = {
  iterations: 1000,
  maxSwaps: 2,
  topCandidates: 10,
  confidenceLevel: 0.95,
};

/**
 * Genera un numero casuale con distribuzione normale (Box-Muller)
 */
function randomNormal(mean: number, stdDev: number): number {
  const u1 = Math.random();
  const u2 = Math.random();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return mean + z * stdDev;
}

/**
 * Stima la deviazione standard dei punti basata sulla variabilità storica
 * Approssimazione: più PGv = meno varianza
 */
function estimateStdDev(player: ScoredPlayer): number {
  const baseFM = player.fm || 5.5;
  const pgv = player.pgv || 1;
  
  // Varianza base proporzionale alla FM (giocatori con FM alta variano di più)
  const baseVariance = 0.5 + (baseFM - 5) * 0.1;
  
  // Riduzione varianza con più partite (più dati = più confidenza)
  const pgvFactor = Math.max(0.3, 1 - pgv / 30);
  
  // Attaccanti hanno più varianza (gol o non gol)
  const roleFactor = player.ruolo === 'A' ? 1.3 : 
                     player.ruolo === 'C' ? 1.1 : 
                     player.ruolo === 'P' ? 0.8 : 1.0;
  
  return Math.max(0.3, baseVariance * pgvFactor * roleFactor);
}

/**
 * Simula i fantapunti di un giocatore per una singola giornata
 */
function simulatePlayerPoints(player: ScoredPlayer): number {
  const expectedPoints = player.mlPrediction ?? player.fm ?? 5.5;
  const stdDev = estimateStdDev(player);
  
  // Simula con distribuzione normale
  let points = randomNormal(expectedPoints, stdDev);
  
  // Floor: nessun punteggio negativo (ma può essere 0 se non gioca)
  points = Math.max(0, points);
  
  // Simula probabilità di non giocare (ridotto a 0)
  const probNotPlaying = player.probabilitaTitolarita 
    ? 1 - player.probabilitaTitolarita 
    : 0.1;
  
  if (Math.random() < probNotPlaying * 0.3) {
    points = 0;
  }
  
  return points;
}

/**
 * Simula i fantapunti totali della squadra per N giornate
 */
function simulateTeamPoints(team: ScoredPlayer[], numGiornate: number = 5): number {
  let total = 0;
  
  for (let g = 0; g < numGiornate; g++) {
    for (const player of team) {
      total += simulatePlayerPoints(player);
    }
  }
  
  return total;
}

/**
 * Esegue simulazione Monte Carlo per confrontare due configurazioni di squadra
 */
export function runMonteCarloSimulation(
  teamBefore: ScoredPlayer[],
  teamAfter: ScoredPlayer[],
  config: SimulationConfig = DEFAULT_SIM_CONFIG
): { improvementProb: number; expectedGain: number; gainDistribution: number[] } {
  const gains: number[] = [];
  let improvements = 0;
  
  for (let i = 0; i < config.iterations; i++) {
    const pointsBefore = simulateTeamPoints(teamBefore, 5);
    const pointsAfter = simulateTeamPoints(teamAfter, 5);
    const gain = pointsAfter - pointsBefore;
    
    gains.push(gain);
    if (gain > 0) improvements++;
  }
  
  // Ordina per calcolo percentili
  gains.sort((a, b) => a - b);
  
  const expectedGain = gains.reduce((sum, g) => sum + g, 0) / gains.length;
  const improvementProb = improvements / config.iterations;
  
  return {
    improvementProb,
    expectedGain,
    gainDistribution: gains,
  };
}

/**
 * Calcola statistiche dalla distribuzione dei gain
 */
function calculateDistributionStats(distribution: number[]): {
  min: number;
  max: number;
  percentile25: number;
  percentile75: number;
  variance: number;
} {
  const sorted = [...distribution].sort((a, b) => a - b);
  const n = sorted.length;
  
  const mean = sorted.reduce((sum, v) => sum + v, 0) / n;
  const variance = sorted.reduce((sum, v) => sum + (v - mean) ** 2, 0) / n;
  
  return {
    min: sorted[0],
    max: sorted[n - 1],
    percentile25: sorted[Math.floor(n * 0.25)],
    percentile75: sorted[Math.floor(n * 0.75)],
    variance,
  };
}

/**
 * Determina il livello di rischio basato sulla varianza e probabilità
 */
function determineRiskLevel(
  variance: number, 
  improvementProb: number
): 'low' | 'medium' | 'high' {
  if (improvementProb >= 0.7 && variance < 5) return 'low';
  if (improvementProb >= 0.5 && variance < 10) return 'medium';
  return 'high';
}

/**
 * Genera tutti i possibili swap 1-a-1 validi
 */
export function generatePossibleSwaps(
  teamPlayers: ScoredPlayer[],
  freeAgents: ScoredPlayer[],
  config: SimulationConfig = DEFAULT_SIM_CONFIG
): Array<{ toRelease: ScoredPlayer; toAcquire: ScoredPlayer }> {
  const swaps: Array<{ toRelease: ScoredPlayer; toAcquire: ScoredPlayer }> = [];
  
  // Per ogni ruolo
  const roles: Array<'P' | 'D' | 'C' | 'A'> = ['P', 'D', 'C', 'A'];
  
  console.log('  [SimEngine] 🔍 generatePossibleSwaps - Analisi per ruolo:');
  
  for (const ruolo of roles) {
    // Candidati da svincolare (peggiori del ruolo in rosa)
    const teamOfRole = filterByRuolo(teamPlayers, ruolo);
    const worstInTeam = sortByScore(teamOfRole, true).slice(0, config.topCandidates);
    
    // Candidati da acquistare (migliori svincolati del ruolo)
    const freeOfRole = excludeFuoriLista(filterByRuolo(freeAgents, ruolo));
    const bestFree = sortByScore(freeOfRole, false).slice(0, config.topCandidates);
    
    console.log(`    [${ruolo}] Team: ${teamOfRole.length} (worst ${worstInTeam.length}), Svincolati: ${freeOfRole.length} (best ${bestFree.length})`);
    
    if (worstInTeam.length > 0 && bestFree.length > 0) {
      console.log(`      Worst in team: ${worstInTeam.map(p => `${p.nome}(${p.finalScore.toFixed(1)})`).join(', ')}`);
      console.log(`      Best free: ${bestFree.map(p => `${p.nome}(${p.finalScore.toFixed(1)})`).join(', ')}`);
    }
    
    // Genera combinazioni
    let validSwapsForRole = 0;
    for (const toRelease of worstInTeam) {
      for (const toAcquire of bestFree) {
        // Solo swap che migliorano lo score base
        if (toAcquire.finalScore > toRelease.finalScore) {
          swaps.push({ toRelease, toAcquire });
          validSwapsForRole++;
        }
      }
    }
    console.log(`      → Swap validi per ${ruolo}: ${validSwapsForRole}`);
  }
  
  return swaps;
}

/**
 * Valuta un singolo swap con simulazione Monte Carlo
 */
export function evaluateSwap(
  teamPlayers: ScoredPlayer[],
  swap: { toRelease: ScoredPlayer; toAcquire: ScoredPlayer },
  config: SimulationConfig = DEFAULT_SIM_CONFIG
): SimulationResult {
  // Crea la squadra dopo lo swap
  const teamAfter = teamPlayers.map(p => 
    p.id === swap.toRelease.id ? swap.toAcquire : p
  );
  
  // Esegui simulazione
  const simResult = runMonteCarloSimulation(teamPlayers, teamAfter, config);
  const stats = calculateDistributionStats(simResult.gainDistribution);
  
  return {
    swap,
    expectedPoints: simResult.expectedGain,
    variance: stats.variance,
    minPoints: stats.min,
    maxPoints: stats.max,
    percentile25: stats.percentile25,
    percentile75: stats.percentile75,
    probability: simResult.improvementProb,
    riskLevel: determineRiskLevel(stats.variance, simResult.improvementProb),
  };
}

/**
 * Trova i migliori swap ordinati per expected improvement
 * BILANCIATO PER RUOLO: assicura che ogni ruolo sia rappresentato
 */
export function findBestSwaps(
  teamPlayers: ScoredPlayer[],
  freeAgents: ScoredPlayer[],
  config: SimulationConfig = DEFAULT_SIM_CONFIG,
  maxResults: number = 12,
  maxPerRole: number = 3
): SimulationResult[] {
  console.log('[SimEngine] 🎲 findBestSwaps - Inizio...');
  console.log(`[SimEngine]   Config: iterations=${config.iterations}, topCandidates=${config.topCandidates}`);
  
  const possibleSwaps = generatePossibleSwaps(teamPlayers, freeAgents, config);
  console.log(`[SimEngine] 📊 Trovati ${possibleSwaps.length} swap possibili totali`);
  
  // Raggruppa swap per ruolo per garantire bilanciamento
  const swapsByRole: Record<string, typeof possibleSwaps> = { P: [], D: [], C: [], A: [] };
  possibleSwaps.forEach(swap => {
    const ruolo = swap.toRelease.ruolo;
    if (swapsByRole[ruolo]) {
      swapsByRole[ruolo].push(swap);
    }
  });
  
  console.log('[SimEngine]   Swap per ruolo:', {
    P: swapsByRole['P'].length,
    D: swapsByRole['D'].length,
    C: swapsByRole['C'].length,
    A: swapsByRole['A'].length,
  });
  
  // Prendi i migliori swap per ogni ruolo (bilanciato)
  const swapsToEvaluate: typeof possibleSwaps = [];
  const maxPerRoleToSim = Math.ceil(50 / 4); // ~12 per ruolo
  
  for (const ruolo of ['P', 'D', 'C', 'A']) {
    const roleSwaps = swapsByRole[ruolo].slice(0, maxPerRoleToSim);
    swapsToEvaluate.push(...roleSwaps);
  }
  
  console.log(`[SimEngine] 🔄 Valutazione Monte Carlo di ${swapsToEvaluate.length} swap...`);
  
  // Valuta ogni swap
  const results: SimulationResult[] = [];
  let evaluated = 0;
  
  for (const swap of swapsToEvaluate) {
    const result = evaluateSwap(teamPlayers, swap, {
      ...config,
      iterations: Math.min(config.iterations, 200), // Ridotto per performance
    });
    results.push(result);
    evaluated++;
    if (evaluated % 20 === 0) {
      console.log(`[SimEngine]   ...valutati ${evaluated}/${swapsToEvaluate.length}`);
    }
  }
  
  // Raggruppa risultati per ruolo e prendi i migliori di ogni ruolo
  const resultsByRole: Record<string, SimulationResult[]> = { P: [], D: [], C: [], A: [] };
  results.forEach(r => {
    const ruolo = r.swap.toRelease.ruolo;
    if (resultsByRole[ruolo]) {
      resultsByRole[ruolo].push(r);
    }
  });
  
  // Ordina ogni ruolo e prendi maxPerRole
  const balancedResults: SimulationResult[] = [];
  for (const ruolo of ['P', 'D', 'C', 'A']) {
    resultsByRole[ruolo].sort((a, b) => b.expectedPoints - a.expectedPoints);
    const topForRole = resultsByRole[ruolo].slice(0, maxPerRole);
    balancedResults.push(...topForRole);
    console.log(`[SimEngine]   ${ruolo}: ${resultsByRole[ruolo].length} risultati → top ${topForRole.length}`, 
      topForRole.map(r => `${r.swap.toRelease.nome}→${r.swap.toAcquire.nome}(+${r.expectedPoints.toFixed(1)})`).join(', ') || 'NESSUNO'
    );
  }
  
  // Ordina finale per expected points
  balancedResults.sort((a, b) => b.expectedPoints - a.expectedPoints);
  
  console.log(`[SimEngine] ✅ Returning ${balancedResults.length} risultati bilanciati (max ${maxResults})`);
  return balancedResults.slice(0, maxResults);
}

/**
 * Esegue l'ottimizzazione completa per ALGO 3
 * Restituisce i migliori swap con analisi Monte Carlo
 */
export async function runOptimizationAlgorithm(
  teamPlayers: ScoredPlayer[],
  freeAgents: ScoredPlayer[],
  config: SimulationConfig = DEFAULT_SIM_CONFIG
): Promise<SimulationResult[]> {
  // Esegui in modo asincrono per non bloccare UI
  return new Promise((resolve) => {
    // Usa setTimeout per dare respiro all'event loop
    setTimeout(() => {
      // 15 risultati, max 4 per ruolo per bilanciamento
      const results = findBestSwaps(teamPlayers, freeAgents, config, 15, 4);
      resolve(results);
    }, 0);
  });
}

/**
 * Formatta un SimulationResult per display
 */
export function formatSimulationResult(result: SimulationResult): string {
  const { swap, expectedPoints, probability, riskLevel } = result;
  const sign = expectedPoints >= 0 ? '+' : '';
  
  return `Svincola ${swap.toRelease.nome} → Acquista ${swap.toAcquire.nome}: ` +
         `${sign}${expectedPoints.toFixed(2)} punti attesi ` +
         `(prob. ${(probability * 100).toFixed(0)}%, rischio ${riskLevel})`;
}
