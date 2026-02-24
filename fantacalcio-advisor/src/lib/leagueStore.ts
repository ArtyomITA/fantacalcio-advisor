/**
 * League Store - Gestione campionati con persistenza localStorage
 * 
 * Funzionalità:
 * - CRUD campionati
 * - Update svincolati
 * - Rimozione/ripristino giocatori svincolati
 * - Persistenza locale
 */

import { 
  Player, 
  RosePlayer, 
  League, 
  LeagueId, 
  LeagueData, 
  LeagueStoreState 
} from './types';
import { 
  parseCalciatori, 
  parseRose, 
  parseSvincolati,
  mergeRoseWithCalciatori, 
  getSvincolati,
  normalizeName 
} from './toon';

// ========================================
// COSTANTI
// ========================================

const STORAGE_KEY = 'fantacalcio-leagues';

// ========================================
// UTILITIES
// ========================================

/**
 * Genera un ID univoco per un campionato basato sul nome
 */
export function makeLeagueId(name: string): LeagueId {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30);
  return `${slug}-${Date.now()}`;
}

/**
 * Genera una chiave stabile per identificare un giocatore
 * Usa: normalizeName(nome) + squadra + ruolo
 */
export function makePlayerKey(player: Player): string {
  const normalizedName = normalizeName(player.nome).toLowerCase();
  const squadra = (player.squadra || '').toLowerCase();
  const ruolo = player.ruolo || '';
  return `${normalizedName}|${squadra}|${ruolo}`;
}

/**
 * Genera un hash semplice di una stringa (per tracking modifiche file)
 */
function simpleHash(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(36);
}

// ========================================
// STORAGE
// ========================================

/**
 * Carica lo stato dal localStorage
 */
function loadState(): LeagueStoreState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { leagues: [], leagueDataMap: {}, activeLeagueId: null };
    }
    const parsed = JSON.parse(raw) as LeagueStoreState;
    // Validazione base
    if (!Array.isArray(parsed.leagues)) {
      parsed.leagues = [];
    }
    if (!parsed.leagueDataMap || typeof parsed.leagueDataMap !== 'object') {
      parsed.leagueDataMap = {};
    }
    return parsed;
  } catch (e) {
    console.error('Errore caricamento state leagues:', e);
    return { leagues: [], leagueDataMap: {}, activeLeagueId: null };
  }
}

/**
 * Salva lo stato nel localStorage
 */
function saveState(state: LeagueStoreState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.error('Errore salvataggio state leagues:', e);
    // Potrebbe essere quota exceeded, prova a pulire vecchi dati
    if (e instanceof DOMException && e.name === 'QuotaExceededError') {
      console.warn('Storage quota exceeded, tentativo pulizia...');
    }
  }
}

// ========================================
// LEAGUE CRUD
// ========================================

/**
 * Lista tutti i campionati
 */
export function listLeagues(): League[] {
  const state = loadState();
  return state.leagues;
}

/**
 * Ottiene i dati di un campionato
 */
export function getLeagueData(leagueId: LeagueId): LeagueData | null {
  const state = loadState();
  return state.leagueDataMap[leagueId] || null;
}

/**
 * Ottiene il campionato attivo
 */
export function getActiveLeagueId(): LeagueId | null {
  const state = loadState();
  return state.activeLeagueId;
}

/**
 * Imposta il campionato attivo
 */
export function setActiveLeagueId(leagueId: LeagueId | null): void {
  const state = loadState();
  state.activeLeagueId = leagueId;
  saveState(state);
}

/**
 * Aggiunge un nuovo campionato dai file TOON
 * 
 * @param name Nome del campionato
 * @param calciatoriToon Contenuto file lista_calciatori.toon
 * @param roseToon Contenuto file rose.toon
 * @param svincolatiToon Contenuto file lista_svincolati.toon (opzionale)
 * @returns LeagueId del nuovo campionato
 */
export function addLeagueFromToon(
  name: string,
  calciatoriToon: string,
  roseToon: string,
  svincolatiToon?: string
): LeagueId {
  const state = loadState();
  
  // Parse dei file
  const calciatori = parseCalciatori(calciatoriToon);
  const rose = parseRose(roseToon);
  const merged = mergeRoseWithCalciatori(rose, calciatori);
  
  // Svincolati: usa file dedicato se presente, altrimenti deriva da merged
  let svincolati: Player[];
  if (svincolatiToon && svincolatiToon.trim()) {
    svincolati = parseSvincolati(svincolatiToon);
  } else {
    svincolati = getSvincolati(calciatori);
  }
  
  // Crea league
  const leagueId = makeLeagueId(name);
  const now = Date.now();
  
  const league: League = {
    id: leagueId,
    name,
    createdAt: now,
    updatedAt: now,
    sourceMeta: {
      calciatoriHash: simpleHash(calciatoriToon),
      roseHash: simpleHash(roseToon),
      svincolatiHash: svincolatiToon ? simpleHash(svincolatiToon) : undefined,
    },
  };
  
  const leagueData: LeagueData = {
    leagueId,
    calciatori,
    rose,
    merged,
    svincolati,
    removedFreeAgents: {},
  };
  
  // Salva
  state.leagues.push(league);
  state.leagueDataMap[leagueId] = leagueData;
  
  // Se è il primo campionato, impostalo come attivo
  if (state.leagues.length === 1) {
    state.activeLeagueId = leagueId;
  }
  
  saveState(state);
  
  console.log(`[LeagueStore] Campionato "${name}" creato con ID: ${leagueId}`);
  console.log(`  - Calciatori: ${calciatori.length}`);
  console.log(`  - Rose: ${rose.length} giocatori`);
  console.log(`  - Merged: ${merged.length}`);
  console.log(`  - Svincolati: ${svincolati.length}`);
  
  return leagueId;
}

/**
 * Aggiorna solo gli svincolati di un campionato
 * Mantiene i removedFreeAgents esistenti
 */
export function updateLeagueSvincolati(leagueId: LeagueId, svincolatiToon: string): void {
  const state = loadState();
  const leagueData = state.leagueDataMap[leagueId];
  
  if (!leagueData) {
    throw new Error(`Campionato ${leagueId} non trovato`);
  }
  
  // Parse nuovi svincolati
  const newSvincolati = parseSvincolati(svincolatiToon);
  
  // Mantieni i rimossi che esistono ancora nella nuova lista
  const newRemovedFreeAgents: Record<string, boolean> = {};
  const newKeys = new Set(newSvincolati.map(makePlayerKey));
  
  Object.keys(leagueData.removedFreeAgents).forEach(key => {
    if (newKeys.has(key)) {
      newRemovedFreeAgents[key] = true;
    }
  });
  
  // Aggiorna
  leagueData.svincolati = newSvincolati;
  leagueData.removedFreeAgents = newRemovedFreeAgents;
  
  // Aggiorna metadata league
  const league = state.leagues.find(l => l.id === leagueId);
  if (league) {
    league.updatedAt = Date.now();
    league.sourceMeta = {
      ...league.sourceMeta,
      svincolatiHash: simpleHash(svincolatiToon),
    };
  }
  
  saveState(state);
  
  console.log(`[LeagueStore] Svincolati aggiornati per "${leagueId}"`);
  console.log(`  - Nuovi svincolati: ${newSvincolati.length}`);
  console.log(`  - Rimossi preservati: ${Object.keys(newRemovedFreeAgents).length}`);
}

/**
 * Aggiorna tutto il campionato (calciatori, rose, svincolati)
 * Mantiene i removedFreeAgents che esistono ancora
 */
export function updateLeagueAll(
  leagueId: LeagueId,
  calciatoriToon: string,
  roseToon: string,
  svincolatiToon?: string
): void {
  const state = loadState();
  const leagueData = state.leagueDataMap[leagueId];
  
  if (!leagueData) {
    throw new Error(`Campionato ${leagueId} non trovato`);
  }
  
  // Parse nuovi dati
  const calciatori = parseCalciatori(calciatoriToon);
  const rose = parseRose(roseToon);
  const merged = mergeRoseWithCalciatori(rose, calciatori);
  
  let svincolati: Player[];
  if (svincolatiToon && svincolatiToon.trim()) {
    svincolati = parseSvincolati(svincolatiToon);
  } else {
    svincolati = getSvincolati(calciatori);
  }
  
  // Mantieni i rimossi che esistono ancora
  const newRemovedFreeAgents: Record<string, boolean> = {};
  const newKeys = new Set(svincolati.map(makePlayerKey));
  
  Object.keys(leagueData.removedFreeAgents).forEach(key => {
    if (newKeys.has(key)) {
      newRemovedFreeAgents[key] = true;
    }
  });
  
  // Aggiorna tutto
  leagueData.calciatori = calciatori;
  leagueData.rose = rose;
  leagueData.merged = merged;
  leagueData.svincolati = svincolati;
  leagueData.removedFreeAgents = newRemovedFreeAgents;
  
  // Aggiorna metadata league
  const league = state.leagues.find(l => l.id === leagueId);
  if (league) {
    league.updatedAt = Date.now();
    league.sourceMeta = {
      calciatoriHash: simpleHash(calciatoriToon),
      roseHash: simpleHash(roseToon),
      svincolatiHash: svincolatiToon ? simpleHash(svincolatiToon) : undefined,
    };
  }
  
  saveState(state);
  
  console.log(`[LeagueStore] Campionato "${leagueId}" aggiornato completamente`);
}

/**
 * Elimina un campionato
 */
export function deleteLeague(leagueId: LeagueId): void {
  const state = loadState();
  
  state.leagues = state.leagues.filter(l => l.id !== leagueId);
  delete state.leagueDataMap[leagueId];
  
  // Se era attivo, seleziona un altro
  if (state.activeLeagueId === leagueId) {
    state.activeLeagueId = state.leagues.length > 0 ? state.leagues[0].id : null;
  }
  
  saveState(state);
  console.log(`[LeagueStore] Campionato "${leagueId}" eliminato`);
}

// ========================================
// FREE AGENTS MANAGEMENT
// ========================================

/**
 * Rimuove uno svincolato (marca come non disponibile)
 */
export function removeFreeAgent(leagueId: LeagueId, player: Player): void {
  const state = loadState();
  const leagueData = state.leagueDataMap[leagueId];
  
  if (!leagueData) {
    throw new Error(`Campionato ${leagueId} non trovato`);
  }
  
  const key = makePlayerKey(player);
  leagueData.removedFreeAgents[key] = true;
  
  saveState(state);
  console.log(`[LeagueStore] Svincolato rimosso: ${player.nome} (${key})`);
}

/**
 * Ripristina uno svincolato rimosso
 */
export function restoreFreeAgent(leagueId: LeagueId, player: Player): void {
  const state = loadState();
  const leagueData = state.leagueDataMap[leagueId];
  
  if (!leagueData) {
    throw new Error(`Campionato ${leagueId} non trovato`);
  }
  
  const key = makePlayerKey(player);
  delete leagueData.removedFreeAgents[key];
  
  saveState(state);
  console.log(`[LeagueStore] Svincolato ripristinato: ${player.nome}`);
}

/**
 * Pulisce tutti i rimossi
 */
export function clearRemovedFreeAgents(leagueId: LeagueId): void {
  const state = loadState();
  const leagueData = state.leagueDataMap[leagueId];
  
  if (!leagueData) {
    throw new Error(`Campionato ${leagueId} non trovato`);
  }
  
  leagueData.removedFreeAgents = {};
  saveState(state);
  console.log(`[LeagueStore] Rimossi puliti per "${leagueId}"`);
}

/**
 * Ottiene gli svincolati disponibili (filtrati dai rimossi)
 */
export function getAvailableFreeAgents(leagueId: LeagueId): Player[] {
  const leagueData = getLeagueData(leagueId);
  if (!leagueData) return [];
  
  return leagueData.svincolati.filter(p => {
    const key = makePlayerKey(p);
    return !leagueData.removedFreeAgents[key];
  });
}

/**
 * Ottiene gli svincolati rimossi
 */
export function getRemovedFreeAgents(leagueId: LeagueId): Player[] {
  const leagueData = getLeagueData(leagueId);
  if (!leagueData) return [];
  
  return leagueData.svincolati.filter(p => {
    const key = makePlayerKey(p);
    return leagueData.removedFreeAgents[key] === true;
  });
}

/**
 * Controlla se un giocatore è rimosso
 */
export function isPlayerRemoved(leagueId: LeagueId, player: Player): boolean {
  const leagueData = getLeagueData(leagueId);
  if (!leagueData) return false;
  
  const key = makePlayerKey(player);
  return leagueData.removedFreeAgents[key] === true;
}

// ========================================
// DEMO LEAGUE
// ========================================

/**
 * Crea un campionato demo dai file in /public/data
 */
export async function createDemoLeague(): Promise<LeagueId> {
  try {
    const [calciatoriRes, svincolatiRes, roseRes] = await Promise.all([
      fetch('/data/lista_calciatori.toon'),
      fetch('/data/lista_svincolati.toon'),
      fetch('/data/rose.toon').catch(() => null), // Rose potrebbe non esistere
    ]);
    
    if (!calciatoriRes.ok) {
      throw new Error(`Calciatori: HTTP ${calciatoriRes.status}`);
    }
    if (!svincolatiRes.ok) {
      throw new Error(`Svincolati: HTTP ${svincolatiRes.status}`);
    }
    
    const calciatoriText = await calciatoriRes.text();
    const svincolatiText = await svincolatiRes.text();
    
    // Rose: se non esiste, crea un file vuoto fittizio
    let roseText = 'rose[0]{FantaSquadra,Ruolo,Calciatore,Squadra,Costo}:';
    if (roseRes && roseRes.ok) {
      roseText = await roseRes.text();
    }
    
    return addLeagueFromToon(
      'Demo League',
      calciatoriText,
      roseText,
      svincolatiText
    );
  } catch (e) {
    console.error('Errore creazione demo league:', e);
    throw e;
  }
}

// ========================================
// EXPORT PER DEBUG
// ========================================

export function debugState(): LeagueStoreState {
  return loadState();
}

export function clearAllData(): void {
  localStorage.removeItem(STORAGE_KEY);
  console.log('[LeagueStore] Tutti i dati eliminati');
}
