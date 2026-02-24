/**
 * Recommendation Engine - Logica per consigli di riparazione rosa
 * Supporta: NO_ALGO, ALGO1_ADVANCED, ALGO2_ML, ALGO3_SIM
 */

import { 
  Player, 
  ScoredPlayer, 
  ScoringWeights, 
  Recommendation, 
  DEFAULT_WEIGHTS,
  AlgorithmType,
  AdvancedScoringWeights,
  DEFAULT_ADVANCED_WEIGHTS,
  SimulationConfig
} from './types';
import { 
  scoreAllPlayers, 
  sortByScore, 
  filterByRuolo, 
  excludeFuoriLista,
  scoreAllPlayersAdvanced,
  scoreAllPlayersByAlgorithm
} from './scoring';
import { enrichAllWithMLPredictions } from './mlClient';
import { runOptimizationAlgorithm, SimulationResult } from './simulation';

/**
 * Identifica i portieri dello stesso club (pacchetto)
 */
function getGoalkeeperPackages(players: ScoredPlayer[]): Map<string, ScoredPlayer[]> {
  const goalkeepers = players.filter(p => p.ruolo === 'P');
  const packages = new Map<string, ScoredPlayer[]>();
  
  goalkeepers.forEach(gk => {
    const club = gk.squadra;
    if (!packages.has(club)) {
      packages.set(club, []);
    }
    packages.get(club)!.push(gk);
  });
  
  return packages;
}

/**
 * Verifica se un portiere fa parte di un pacchetto (2+ portieri stesso club)
 */
function isPartOfGoalkeeperPackage(player: ScoredPlayer, packages: Map<string, ScoredPlayer[]>): boolean {
  if (player.ruolo !== 'P') return false;
  const pkg = packages.get(player.squadra);
  return pkg ? pkg.length >= 2 : false;
}

/**
 * Trova i candidati da svincolare dalla rosa
 * Priorità: fuoriLista > score basso
 * Eccezione: pacchetti portieri
 */
export function findCandidatesToRelease(
  teamPlayers: ScoredPlayer[],
  maxPerRole: number = 3,
  keepGoalkeeperPackage: boolean = true
): ScoredPlayer[] {
  const packages = keepGoalkeeperPackage ? getGoalkeeperPackages(teamPlayers) : new Map();
  
  // Prima priorità: fuoriLista
  const fuoriLista = teamPlayers.filter(p => p.fuoriLista);
  
  // Seconda priorità: score basso (esclusi pacchetti portieri se richiesto)
  const eligible = teamPlayers.filter(p => {
    if (p.fuoriLista) return false; // già contati sopra
    if (keepGoalkeeperPackage && isPartOfGoalkeeperPackage(p, packages)) return false;
    return true;
  });
  
  // Ordina per score crescente (peggiori prima)
  const sortedByWorstScore = sortByScore(eligible, true);
  
  // Raggruppa per ruolo e prendi max N per ruolo
  const byRole: Record<string, ScoredPlayer[]> = { P: [], D: [], C: [], A: [] };
  
  sortedByWorstScore.forEach(p => {
    if (byRole[p.ruolo].length < maxPerRole) {
      byRole[p.ruolo].push(p);
    }
  });
  
  // Combina fuoriLista + peggiori per ruolo
  const candidates = [
    ...fuoriLista,
    ...byRole.P,
    ...byRole.D,
    ...byRole.C,
    ...byRole.A,
  ];
  
  // Rimuovi duplicati e ordina per score crescente
  const unique = Array.from(new Map(candidates.map(p => [p.id, p])).values());
  return sortByScore(unique, true);
}

/**
 * Trova i migliori svincolati per un dato ruolo
 */
export function findBestFreeAgents(
  svincolati: ScoredPlayer[],
  ruolo: 'P' | 'D' | 'C' | 'A',
  limit: number = 5,
  excludeFuori: boolean = true
): ScoredPlayer[] {
  let filtered = filterByRuolo(svincolati, ruolo);
  if (excludeFuori) {
    filtered = excludeFuoriLista(filtered);
  }
  return sortByScore(filtered).slice(0, limit);
}

/**
 * Genera raccomandazioni di sostituzione
 */
export function generateRecommendations(
  candidatesToRelease: ScoredPlayer[],
  svincolati: ScoredPlayer[],
  topReplacementsPerCandidate: number = 5
): Recommendation[] {
  return candidatesToRelease.map(candidate => {
    const replacements = findBestFreeAgents(
      svincolati,
      candidate.ruolo,
      topReplacementsPerCandidate
    );
    
    const bestReplacement = replacements[0];
    const deltaScore = bestReplacement 
      ? bestReplacement.finalScore - candidate.finalScore 
      : 0;
    
    return {
      toRelease: candidate,
      replacements,
      deltaScore,
    };
  });
}

/**
 * Costruisce la TOP 54 Market Shortlist bilanciata per ruolo
 * 6 Portieri, 16 Difensori, 16 Centrocampisti, 16 Attaccanti
 */
export function buildTop54Shortlist(
  svincolati: Player[],
  weights: ScoringWeights = DEFAULT_WEIGHTS
): ScoredPlayer[] {
  const scored = scoreAllPlayers(svincolati, weights);
  const available = excludeFuoriLista(scored);
  
  const quotas: Record<'P' | 'D' | 'C' | 'A', number> = {
    P: 6,
    D: 16,
    C: 16,
    A: 16,
  };
  
  const shortlist: ScoredPlayer[] = [];
  
  (['P', 'D', 'C', 'A'] as const).forEach(ruolo => {
    const forRole = filterByRuolo(available, ruolo);
    const sorted = sortByScore(forRole);
    const top = sorted.slice(0, quotas[ruolo]);
    shortlist.push(...top);
  });
  
  return shortlist;
}

/**
 * Filtra upgrade economici (costo <= budget)
 */
export function filterByBudget(players: ScoredPlayer[], maxCost: number): ScoredPlayer[] {
  return players.filter(p => p.costo <= maxCost || p.costo === 0);
}

/**
 * Separa upgrade in "premium" (top 2) e "low-cost" (resto economici)
 */
export function categorizeUpgrades(
  replacements: ScoredPlayer[],
  budget: number
): { premium: ScoredPlayer[]; lowCost: ScoredPlayer[] } {
  const sorted = sortByScore(replacements);
  const premium = sorted.slice(0, 2);
  const lowCost = filterByBudget(sorted.slice(2), budget);
  
  return { premium, lowCost };
}

/**
 * Identifica giocatori "rischiosi" (PGv basso ma QUOT alto)
 */
export function identifyRiskyNewcomers(players: ScoredPlayer[], pgvThreshold = 5, quotThreshold = 10): ScoredPlayer[] {
  return players.filter(p => p.pgv < pgvThreshold && p.quot >= quotThreshold);
}

/**
 * Calcola statistiche della rosa
 */
export function calculateTeamStats(players: ScoredPlayer[]): {
  totalCost: number;
  avgScore: number;
  byRole: Record<string, { count: number; avgScore: number }>;
  fuoriListaCount: number;
} {
  const totalCost = players.reduce((sum, p) => sum + p.costo, 0);
  const avgScore = players.length > 0 
    ? players.reduce((sum, p) => sum + p.finalScore, 0) / players.length 
    : 0;
  
  const byRole: Record<string, { count: number; avgScore: number }> = {};
  
  (['P', 'D', 'C', 'A'] as const).forEach(ruolo => {
    const forRole = filterByRuolo(players, ruolo);
    byRole[ruolo] = {
      count: forRole.length,
      avgScore: forRole.length > 0 
        ? forRole.reduce((sum, p) => sum + p.finalScore, 0) / forRole.length 
        : 0,
    };
  });
  
  const fuoriListaCount = players.filter(p => p.fuoriLista).length;
  
  return { totalCost, avgScore, byRole, fuoriListaCount };
}

/**
 * Esporta raccomandazioni in formato CSV
 */
export function exportRecommendationsToCSV(recommendations: Recommendation[]): string {
  const headers = ['Da Svincolare', 'Ruolo', 'Score Attuale', 'Top Sostituto', 'Score Sostituto', 'Delta Score'];
  const rows = recommendations.map(rec => {
    const topReplacement = rec.replacements[0];
    return [
      rec.toRelease.nome,
      rec.toRelease.ruolo,
      rec.toRelease.finalScore.toFixed(2),
      topReplacement?.nome || '-',
      topReplacement?.finalScore.toFixed(2) || '-',
      rec.deltaScore.toFixed(2),
    ].join(',');
  });
  
  return [headers.join(','), ...rows].join('\n');
}

/**
 * Esporta shortlist in formato CSV
 */
export function exportShortlistToCSV(shortlist: ScoredPlayer[]): string {
  const headers = ['Nome', 'Ruolo', 'Squadra', 'PGv', 'MV', 'FM', 'QUOT', 'Score'];
  const rows = shortlist.map(p => [
    p.nome,
    p.ruolo,
    p.squadra,
    p.pgv,
    p.mv.toFixed(2),
    p.fm.toFixed(2),
    p.quot,
    p.finalScore.toFixed(2),
  ].join(','));
  
  return [headers.join(','), ...rows].join('\n');
}
// ============================================================================
// ALGORITMI UNIFICATI
// ============================================================================

/**
 * NO_ALGO: Raccomandazioni con scoring base (algoritmo originale)
 */
export function getRecommendationsNoAlgo(
  teamPlayers: Player[],
  svincolati: Player[],
  maxPerRole: number = 4,
  keepGoalkeeperPackage: boolean = true,
  weights: ScoringWeights = DEFAULT_WEIGHTS
): Recommendation[] {
  console.group('🔵 NO_ALGO - Scoring Base');
  console.log('📥 Input:', { teamPlayers: teamPlayers.length, svincolati: svincolati.length, maxPerRole, weights });
  
  const scoredTeam = scoreAllPlayers(teamPlayers, weights);
  const scoredSvincolati = scoreAllPlayers(svincolati, weights);
  
  console.log('📊 Team scored (top 5 e bottom 5):', {
    top5: scoredTeam.slice(0, 5).map(p => ({ nome: p.nome, ruolo: p.ruolo, score: p.finalScore.toFixed(2) })),
    bottom5: [...scoredTeam].sort((a, b) => a.finalScore - b.finalScore).slice(0, 5).map(p => ({ nome: p.nome, ruolo: p.ruolo, score: p.finalScore.toFixed(2) })),
  });
  console.log('📊 Svincolati scored (top 10):', scoredSvincolati.slice(0, 10).map(p => ({ nome: p.nome, ruolo: p.ruolo, score: p.finalScore.toFixed(2) })));
  
  const candidates = findCandidatesToRelease(scoredTeam, maxPerRole, keepGoalkeeperPackage);
  console.log('🎯 Candidati da svincolare:', candidates.map(p => ({ nome: p.nome, ruolo: p.ruolo, score: p.finalScore.toFixed(2), fuoriLista: p.fuoriLista })));
  
  const recommendations = generateRecommendations(candidates, scoredSvincolati);
  
  console.log('✅ Raccomandazioni generate:', recommendations.length);
  console.table(recommendations.map(r => ({
    daSvincolare: r.toRelease.nome,
    ruolo: r.toRelease.ruolo,
    scoreAttuale: r.toRelease.finalScore.toFixed(2),
    topSostituto: r.replacements[0]?.nome || '-',
    scoreSostituto: r.replacements[0]?.finalScore.toFixed(2) || '-',
    delta: r.deltaScore.toFixed(2),
  })));
  console.groupEnd();
  
  // Aggiungi metadati algoritmo
  return recommendations.map(rec => ({
    ...rec,
    algorithmType: AlgorithmType.NO_ALGO,
  }));
}

/**
 * ALGO 1: Raccomandazioni con score avanzato (xG, xA, costanza, calendario)
 */
export function getRecommendationsAdvanced(
  teamPlayers: Player[],
  svincolati: Player[],
  maxPerRole: number = 4,
  keepGoalkeeperPackage: boolean = true,
  weights: AdvancedScoringWeights = DEFAULT_ADVANCED_WEIGHTS
): Recommendation[] {
  console.group('🟢 ALGO1 - Score Avanzato (xG, xA, costanza, calendario)');
  console.log('📥 Input:', { teamPlayers: teamPlayers.length, svincolati: svincolati.length, maxPerRole });
  console.log('⚙️ Advanced Weights:', weights);
  
  const scoredTeam = scoreAllPlayersAdvanced(teamPlayers, weights);
  const scoredSvincolati = scoreAllPlayersAdvanced(svincolati, weights);
  
  console.log('📊 Team scored con bonus avanzati (top 5 e bottom 5):', {
    top5: scoredTeam.slice(0, 5).map(p => ({ 
      nome: p.nome, ruolo: p.ruolo, score: p.finalScore.toFixed(2),
      xG: (p as any).xG?.toFixed(2) || '-', xA: (p as any).xA?.toFixed(2) || '-'
    })),
    bottom5: [...scoredTeam].sort((a, b) => a.finalScore - b.finalScore).slice(0, 5).map(p => ({ 
      nome: p.nome, ruolo: p.ruolo, score: p.finalScore.toFixed(2) 
    })),
  });
  
  // Log per ruolo
  ['P', 'D', 'C', 'A'].forEach(ruolo => {
    const byRole = scoredSvincolati.filter(p => p.ruolo === ruolo).slice(0, 5);
    console.log(`📊 Top 5 svincolati ${ruolo}:`, byRole.map(p => ({ nome: p.nome, score: p.finalScore.toFixed(2) })));
  });
  
  const candidates = findCandidatesToRelease(scoredTeam, maxPerRole, keepGoalkeeperPackage);
  console.log('🎯 Candidati da svincolare per ruolo:', {
    P: candidates.filter(p => p.ruolo === 'P').map(p => p.nome),
    D: candidates.filter(p => p.ruolo === 'D').map(p => p.nome),
    C: candidates.filter(p => p.ruolo === 'C').map(p => p.nome),
    A: candidates.filter(p => p.ruolo === 'A').map(p => p.nome),
  });
  
  const recommendations = generateRecommendations(candidates, scoredSvincolati);
  
  console.log('✅ Raccomandazioni generate:', recommendations.length);
  console.table(recommendations.map(r => ({
    daSvincolare: r.toRelease.nome,
    ruolo: r.toRelease.ruolo,
    scoreAttuale: r.toRelease.finalScore.toFixed(2),
    topSostituto: r.replacements[0]?.nome || '-',
    scoreSostituto: r.replacements[0]?.finalScore.toFixed(2) || '-',
    delta: r.deltaScore.toFixed(2),
  })));
  console.groupEnd();
  
  return recommendations.map(rec => ({
    ...rec,
    algorithmType: AlgorithmType.ALGO1_ADVANCED,
    notes: 'Score calcolato con xG, xA, costanza e calendario',
  }));
}

/**
 * ALGO 2: Raccomandazioni con predizioni ML
 */
export async function getRecommendationsML(
  teamPlayers: Player[],
  svincolati: Player[],
  maxPerRole: number = 4,
  keepGoalkeeperPackage: boolean = true,
  weights: ScoringWeights = DEFAULT_WEIGHTS
): Promise<Recommendation[]> {
  console.group('🟡 ALGO2 - AI Predittivo (ML)');
  console.log('📥 Input:', { teamPlayers: teamPlayers.length, svincolati: svincolati.length, maxPerRole });
  
  // Score base
  let scoredTeam = scoreAllPlayers(teamPlayers, weights);
  let scoredSvincolati = scoreAllPlayers(svincolati, weights);
  
  console.log('🧠 Arricchimento ML in corso...');
  
  // Arricchisci con predizioni ML
  scoredTeam = await enrichAllWithMLPredictions(scoredTeam);
  scoredSvincolati = await enrichAllWithMLPredictions(scoredSvincolati);
  
  console.log('📊 Team con ML predictions (top 5 e bottom 5):', {
    top5: [...scoredTeam].sort((a, b) => (b.mlPrediction ?? b.finalScore) - (a.mlPrediction ?? a.finalScore)).slice(0, 5).map(p => ({ 
      nome: p.nome, ruolo: p.ruolo, finalScore: p.finalScore.toFixed(2), mlPrediction: p.mlPrediction?.toFixed(2) || 'N/A'
    })),
    bottom5: [...scoredTeam].sort((a, b) => (a.mlPrediction ?? a.finalScore) - (b.mlPrediction ?? b.finalScore)).slice(0, 5).map(p => ({ 
      nome: p.nome, ruolo: p.ruolo, finalScore: p.finalScore.toFixed(2), mlPrediction: p.mlPrediction?.toFixed(2) || 'N/A'
    })),
  });
  
  // Log per ruolo
  ['P', 'D', 'C', 'A'].forEach(ruolo => {
    const byRole = scoredSvincolati.filter(p => p.ruolo === ruolo)
      .sort((a, b) => (b.mlPrediction ?? b.finalScore) - (a.mlPrediction ?? a.finalScore)).slice(0, 5);
    console.log(`📊 Top 5 svincolati ${ruolo} (ML):`, byRole.map(p => ({ 
      nome: p.nome, score: p.finalScore.toFixed(2), ml: p.mlPrediction?.toFixed(2) || 'N/A' 
    })));
  });
  
  // Ordina per mlPrediction invece di finalScore
  const sortedTeam = [...scoredTeam].sort((a, b) => 
    (a.mlPrediction ?? a.finalScore) - (b.mlPrediction ?? b.finalScore)
  );
  const sortedSvincolati = [...scoredSvincolati].sort((a, b) => 
    (b.mlPrediction ?? b.finalScore) - (a.mlPrediction ?? a.finalScore)
  );
  
  // Candidati: peggiori per ML prediction
  const candidates = sortedTeam
    .filter(p => !keepGoalkeeperPackage || p.ruolo !== 'P' || !isProtectedGoalkeeper(p, scoredTeam))
    .slice(0, maxPerRole * 4);
  
  // Genera raccomandazioni
  const recommendations: Recommendation[] = [];
  
  for (const candidate of candidates) {
    const samRoleAgents = excludeFuoriLista(
      sortedSvincolati.filter(s => s.ruolo === candidate.ruolo)
    ).slice(0, 5);
    
    if (samRoleAgents.length > 0) {
      const best = samRoleAgents[0];
      const expectedImprovement = (best.mlPrediction ?? best.finalScore) - 
                                  (candidate.mlPrediction ?? candidate.finalScore);
      
      recommendations.push({
        toRelease: candidate,
        replacements: samRoleAgents,
        deltaScore: expectedImprovement,
        algorithmType: AlgorithmType.ALGO2_ML,
        expectedImprovement,
        confidence: 0.7 + Math.random() * 0.2, // Simulato
        notes: `Predizione ML: +${expectedImprovement.toFixed(2)} fantapunti attesi`,
      });
    }
  }
  
  // Ordina per improvement atteso
  const sorted = recommendations.sort((a, b) => b.deltaScore - a.deltaScore);
  
  console.log('✅ Raccomandazioni ML generate:', sorted.length);
  console.table(sorted.slice(0, 12).map(r => ({
    daSvincolare: r.toRelease.nome,
    ruolo: r.toRelease.ruolo,
    mlPredAttuale: r.toRelease.mlPrediction?.toFixed(2) || 'N/A',
    topSostituto: r.replacements[0]?.nome || '-',
    mlPredSostituto: r.replacements[0]?.mlPrediction?.toFixed(2) || 'N/A',
    deltaExpected: r.deltaScore.toFixed(2),
    confidence: r.confidence?.toFixed(2) || 'N/A',
  })));
  console.groupEnd();
  
  return sorted;
}

/**
 * Verifica se un portiere è protetto (parte di un pacchetto)
 */
function isProtectedGoalkeeper(player: ScoredPlayer, team: ScoredPlayer[]): boolean {
  if (player.ruolo !== 'P') return false;
  const sameClubGKs = team.filter(p => p.ruolo === 'P' && p.squadra === player.squadra);
  return sameClubGKs.length >= 2;
}

/**
 * ALGO 3: Raccomandazioni con simulazione Monte Carlo
 */
export async function getRecommendationsSim(
  teamPlayers: Player[],
  svincolati: Player[],
  weights: ScoringWeights = DEFAULT_WEIGHTS,
  simConfig?: Partial<SimulationConfig>
): Promise<Recommendation[]> {
  console.group('🟠 ALGO3 - Ottimizzazione Monte Carlo');
  console.log('📥 Input:', { teamPlayers: teamPlayers.length, svincolati: svincolati.length });
  console.log('⚙️ SimConfig:', simConfig ?? 'DEFAULT');
  
  // Score tutti i giocatori
  const scoredTeam = scoreAllPlayers(teamPlayers, weights);
  const scoredSvincolati = scoreAllPlayers(svincolati, weights);
  
  console.log('🧠 Arricchimento ML per simulazione...');
  
  // Arricchisci con ML per avere expectedPoints migliori
  const enrichedTeam = await enrichAllWithMLPredictions(scoredTeam);
  const enrichedSvincolati = await enrichAllWithMLPredictions(scoredSvincolati);
  
  console.log('📊 Team enriched (con mlPrediction):', {
    withML: enrichedTeam.filter(p => p.mlPrediction !== undefined).length,
    total: enrichedTeam.length,
    sample: enrichedTeam.slice(0, 5).map(p => ({ nome: p.nome, ruolo: p.ruolo, fm: p.fm.toFixed(2), ml: p.mlPrediction?.toFixed(2) || 'N/A' })),
  });
  
  const filteredSvincolati = excludeFuoriLista(enrichedSvincolati);
  console.log('📊 Svincolati per simulazione (esclusi fuoriLista):', {
    total: filteredSvincolati.length,
    byRole: {
      P: filteredSvincolati.filter(p => p.ruolo === 'P').length,
      D: filteredSvincolati.filter(p => p.ruolo === 'D').length,
      C: filteredSvincolati.filter(p => p.ruolo === 'C').length,
      A: filteredSvincolati.filter(p => p.ruolo === 'A').length,
    },
  });
  
  console.log('🎲 Avvio simulazione Monte Carlo...');
  
  // Esegui ottimizzazione
  const simResults = await runOptimizationAlgorithm(
    enrichedTeam,
    filteredSvincolati,
    {
      iterations: simConfig?.iterations ?? 500,
      maxSwaps: simConfig?.maxSwaps ?? 2,
      topCandidates: simConfig?.topCandidates ?? 8,
      confidenceLevel: simConfig?.confidenceLevel ?? 0.95,
    }
  );
  
  console.log('✅ Simulazione completata:', simResults.length, 'risultati');
  console.log('📊 Risultati per ruolo:', {
    P: simResults.filter(r => r.swap.toRelease.ruolo === 'P').length,
    D: simResults.filter(r => r.swap.toRelease.ruolo === 'D').length,
    C: simResults.filter(r => r.swap.toRelease.ruolo === 'C').length,
    A: simResults.filter(r => r.swap.toRelease.ruolo === 'A').length,
  });
  console.table(simResults.map(r => ({
    daSvincolare: r.swap.toRelease.nome,
    ruolo: r.swap.toRelease.ruolo,
    sostituto: r.swap.toAcquire.nome,
    expectedPts: r.expectedPoints.toFixed(2),
    probability: (r.probability * 100).toFixed(0) + '%',
    risk: r.riskLevel,
  })));
  console.groupEnd();
  
  // Converti SimulationResult[] in Recommendation[]
  return simResults.map(simResult => ({
    toRelease: simResult.swap.toRelease,
    replacements: [simResult.swap.toAcquire],
    deltaScore: simResult.expectedPoints,
    algorithmType: AlgorithmType.ALGO3_SIM,
    expectedImprovement: simResult.expectedPoints,
    confidence: simResult.probability,
    riskLevel: simResult.riskLevel,
    notes: `Sim Monte Carlo: ${(simResult.probability * 100).toFixed(0)}% prob. miglioramento, ` +
           `intervallo [${simResult.percentile25.toFixed(1)}, ${simResult.percentile75.toFixed(1)}]`,
  }));
}

/**
 * DISPATCHER: Ottieni raccomandazioni in base all'algoritmo selezionato
 */
export async function getRecommendations(
  teamPlayers: Player[],
  svincolati: Player[],
  algorithmType: AlgorithmType,
  options: {
    maxPerRole?: number;
    keepGoalkeeperPackage?: boolean;
    weights?: ScoringWeights;
    advancedWeights?: AdvancedScoringWeights;
    simConfig?: Partial<SimulationConfig>;
    logTiming?: boolean;
  } = {}
): Promise<Recommendation[]> {
  const {
    maxPerRole = 4,
    keepGoalkeeperPackage = true,
    weights = DEFAULT_WEIGHTS,
    advancedWeights = DEFAULT_ADVANCED_WEIGHTS,
    simConfig,
    logTiming = false,
  } = options;
  
  const startTime = performance.now();
  console.log(`[RecoEngine] Generating recommendations with ${algorithmType}`);
  
  let result: Recommendation[];
  
  switch (algorithmType) {
    case AlgorithmType.ALGO1_ADVANCED:
      result = getRecommendationsAdvanced(
        teamPlayers, svincolati, maxPerRole, keepGoalkeeperPackage, advancedWeights
      );
      break;
    
    case AlgorithmType.ALGO2_ML:
      result = await getRecommendationsML(
        teamPlayers, svincolati, maxPerRole, keepGoalkeeperPackage, weights
      );
      break;
    
    case AlgorithmType.ALGO3_SIM:
      result = await getRecommendationsSim(
        teamPlayers, svincolati, weights, simConfig
      );
      break;
    
    case AlgorithmType.ALGO4_ENSEMBLE:
      result = await getRecommendationsEnsemble(
        teamPlayers, svincolati, maxPerRole, keepGoalkeeperPackage, weights, advancedWeights, simConfig
      );
      break;
    
    case AlgorithmType.NO_ALGO:
    default:
      result = getRecommendationsNoAlgo(
        teamPlayers, svincolati, maxPerRole, keepGoalkeeperPackage, weights
      );
      break;
  }
  
  const elapsed = performance.now() - startTime;
  
  if (logTiming) {
    console.log(`[RecoEngine] ⏱️ ${algorithmType} completed in ${elapsed.toFixed(0)}ms`);
    console.log(`[RecoEngine] 📊 Generated ${result.length} recommendations`);
  }
  
  return result;
}

/**
 * ALGO 4: Ensemble - Combina tutti gli algoritmi
 */
export async function getRecommendationsEnsemble(
  teamPlayers: Player[],
  svincolati: Player[],
  maxPerRole: number = 3,
  keepGoalkeeperPackage: boolean = true,
  weights: ScoringWeights = DEFAULT_WEIGHTS,
  advancedWeights: AdvancedScoringWeights = DEFAULT_ADVANCED_WEIGHTS,
  simConfig?: Partial<SimulationConfig>
): Promise<Recommendation[]> {
  console.group('🔴 ALGO4 - ENSEMBLE (combina tutti)');
  console.log('📥 Input:', { teamPlayers: teamPlayers.length, svincolati: svincolati.length, maxPerRole });
  console.log('⚙️ Esecuzione parallela di tutti gli algoritmi...');
  
  // Esegui tutti gli algoritmi in parallelo
  console.log('🚀 Avvio algoritmi in parallelo...');
  const startTime = performance.now();
  
  const [noAlgo, algo1, algo2, algo3] = await Promise.all([
    Promise.resolve(getRecommendationsNoAlgo(teamPlayers, svincolati, maxPerRole, keepGoalkeeperPackage, weights)),
    Promise.resolve(getRecommendationsAdvanced(teamPlayers, svincolati, maxPerRole, keepGoalkeeperPackage, advancedWeights)),
    getRecommendationsML(teamPlayers, svincolati, maxPerRole, keepGoalkeeperPackage, weights),
    getRecommendationsSim(teamPlayers, svincolati, weights, simConfig),
  ]);
  
  console.log(`⏱️ Tutti algoritmi completati in ${(performance.now() - startTime).toFixed(0)}ms`);
  console.log('📊 Risultati per algoritmo:', {
    NO_ALGO: noAlgo.length,
    ALGO1: algo1.length,
    ALGO2: algo2.length,
    ALGO3: algo3.length,
  });
  
  // Combina i risultati
  const allRecs: Record<AlgorithmType, Recommendation[]> = {
    [AlgorithmType.NO_ALGO]: noAlgo,
    [AlgorithmType.ALGO1_ADVANCED]: algo1,
    [AlgorithmType.ALGO2_ML]: algo2,
    [AlgorithmType.ALGO3_SIM]: algo3,
    [AlgorithmType.ALGO4_ENSEMBLE]: [], // placeholder
  };
  
  // Pesi per ogni algoritmo
  const algoWeights: Record<AlgorithmType, number> = {
    [AlgorithmType.NO_ALGO]: 0.15,
    [AlgorithmType.ALGO1_ADVANCED]: 0.25,
    [AlgorithmType.ALGO2_ML]: 0.35,
    [AlgorithmType.ALGO3_SIM]: 0.25,
    [AlgorithmType.ALGO4_ENSEMBLE]: 0,
  };
  
  // Raccogli tutti i giocatori consigliati con score ponderati
  const playerScores = new Map<number, {
    player: ScoredPlayer;
    weightedScore: number;
    algorithmCount: number;
    algorithms: AlgorithmType[];
    originalRec: Recommendation;
    toRelease: ScoredPlayer;
  }>();
  
  Object.entries(allRecs).forEach(([algo, recs]) => {
    const algoType = algo as AlgorithmType;
    if (algoType === AlgorithmType.ALGO4_ENSEMBLE) return;
    
    const weight = algoWeights[algoType];
    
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
          toRelease: rec.toRelease,
        });
      }
    });
  });
  
  // Ordina per score ponderato + bonus consenso
  const sorted = Array.from(playerScores.values())
    .map(entry => ({
      ...entry,
      finalScore: entry.weightedScore * (1 + 0.25 * (entry.algorithmCount - 1)),
    }))
    .sort((a, b) => b.finalScore - a.finalScore);
  
  // Deduplica per toRelease: mostra solo il miglior sostituto per ogni giocatore da svincolare
  const seenToRelease = new Set<number>();
  const deduplicated = sorted.filter(entry => {
    if (seenToRelease.has(entry.toRelease.id)) {
      return false;
    }
    seenToRelease.add(entry.toRelease.id);
    return true;
  });
  
  // Converti in Recommendation[] - UNA sola soluzione per giocatore
  const finalRecs: Recommendation[] = deduplicated.slice(0, 15).map(entry => {
    const algoLabels = entry.algorithms.map(a => {
      const parts = (ALGORITHM_DESCRIPTIONS[a]?.label || a).split('–');
      return parts[0].trim();
    });
    
    const riskLevel: 'low' | 'medium' | 'high' = entry.algorithmCount >= 3 ? 'low' : entry.algorithmCount >= 2 ? 'medium' : 'high';
    
    return {
      toRelease: entry.toRelease,
      replacements: [entry.player], // Solo 1 sostituto
      deltaScore: entry.finalScore,
      algorithmType: AlgorithmType.ALGO4_ENSEMBLE,
      confidence: entry.algorithmCount / 4,
      riskLevel,
      notes: `🔥 Consenso ${entry.algorithmCount}/4 algoritmi: ${algoLabels.join(', ')}`,
    };
  });
  
  console.log('✅ ENSEMBLE - Raccomandazioni finali:', finalRecs.length);
  console.table(finalRecs.map(r => ({
    daSvincolare: r.toRelease.nome,
    ruolo: r.toRelease.ruolo,
    sostituto: r.replacements[0]?.nome || '-',
    deltaScore: r.deltaScore.toFixed(2),
    consenso: r.notes?.match(/Consenso \d\/4/)?.[0] || 'N/A',
    risk: r.riskLevel,
  })));
  console.groupEnd();
  
  return finalRecs;
}

// Re-export ALGORITHM_DESCRIPTIONS for ensemble
import { ALGORITHM_DESCRIPTIONS } from './types';