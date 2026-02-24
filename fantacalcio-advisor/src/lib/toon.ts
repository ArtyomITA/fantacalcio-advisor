/**
 * Parser robusto per file TOON (Token-Oriented Object Notation)
 * Formato: nomeArray[N]{col1,col2,...}:
 *          rigaCSV
 *          ...
 */

import { Player, RosePlayer } from './types';

interface ParsedToon<T> {
  name: string;
  count: number;
  columns: string[];
  data: T[];
}

/**
 * Parse l'header TOON e restituisce nome, count e colonne
 */
function parseHeader(headerLine: string): { name: string; count: number; columns: string[] } {
  // Pattern: nomeArray[N]{col1,col2,...}:
  // Rimuove \r finale se presente
  const cleanLine = headerLine.replace(/\r$/, '').trim();
  const match = cleanLine.match(/^(\w+)\[(\d+)\]\{([^}]+)\}:?$/);
  if (!match) {
    throw new Error(`Invalid TOON header: ${cleanLine}`);
  }
  
  const name = match[1];
  const count = parseInt(match[2], 10);
  const columns = match[3].split(',').map(c => c.trim());
  
  return { name, count, columns };
}

/**
 * Parse una riga CSV gestendo virgole interne a stringhe quotate
 */
function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  
  result.push(current.trim());
  return result;
}

/**
 * Normalizza il nome rimuovendo " *" finale
 */
export function normalizeName(name: string): string {
  return name.replace(/\s*\*$/, '').trim();
}

/**
 * Converte una stringa in numero, gestendo valori vuoti
 */
function toNumber(value: string, defaultValue = 0): number {
  if (!value || value.trim() === '') return defaultValue;
  const num = parseFloat(value);
  return isNaN(num) ? defaultValue : num;
}

/**
 * Mappa il ruolo singolo (R.) al tipo corretto
 */
function mapRuolo(ruolo: string): 'P' | 'D' | 'C' | 'A' {
  const r = ruolo.trim().toUpperCase();
  if (r === 'P') return 'P';
  if (r === 'D') return 'D';
  if (r === 'C') return 'C';
  if (r === 'A') return 'A';
  return 'C'; // default
}

/**
 * Parse file TOON generico
 */
export function parseToon<T>(content: string, rowMapper: (row: Record<string, string>, columns: string[]) => T): ParsedToon<T> {
  const lines = content.split('\n').filter(l => l.trim() !== '');
  
  if (lines.length === 0) {
    throw new Error('Empty TOON file');
  }
  
  const { name, count, columns } = parseHeader(lines[0]);
  const data: T[] = [];
  
  for (let i = 1; i < lines.length; i++) {
    const values = parseCSVLine(lines[i]);
    const row: Record<string, string> = {};
    
    columns.forEach((col, idx) => {
      row[col] = values[idx] || '';
    });
    
    try {
      data.push(rowMapper(row, columns));
    } catch (e) {
      console.warn(`Error parsing row ${i}: ${e}`);
    }
  }
  
  return { name, count, columns, data };
}

/**
 * Parse lista_calciatori.toon o lista_svincolati.toon
 * Colonne: #,Nome,Fuori lista,Sq.,Under,R.,R.MANTRA,PGv,MV,FM,FVM/1000,QUOT.,FantaSquadra,Costo
 */
export function parseCalciatori(content: string): Player[] {
  const result = parseToon<Player>(content, (row) => {
    const nomeRaw = row['Nome'] || '';
    const fuoriListaRaw = row['Fuori lista'] || '';
    
    return {
      id: toNumber(row['#'], 0),
      nome: normalizeName(nomeRaw),
      squadra: row['Sq.'] || '',
      ruolo: mapRuolo(row['R.'] || 'C'),
      mantra: row['R.MANTRA'] || '',
      fuoriLista: fuoriListaRaw.includes('*') || nomeRaw.includes('*'),
      under: row['Under'] ? toNumber(row['Under'], 0) : null,
      pgv: toNumber(row['PGv'], 0),
      mv: toNumber(row['MV'], 0),
      fm: toNumber(row['FM'], 0),
      quot: toNumber(row['QUOT.'], 0),
      fvm: toNumber(row['FVM/1000'], 0),
      costo: toNumber(row['Costo'], 0),
      owner: row['FantaSquadra'] || '',
    };
  });
  
  return result.data;
}

/**
 * Parse rose.toon
 * Colonne: FantaSquadra,Ruolo,Calciatore,Squadra,Costo
 */
export function parseRose(content: string): RosePlayer[] {
  const result = parseToon<RosePlayer>(content, (row) => {
    return {
      fantaSquadra: row['FantaSquadra'] || '',
      ruolo: mapRuolo(row['Ruolo'] || 'C'),
      calciatore: normalizeName(row['Calciatore'] || ''),
      squadra: row['Squadra'] || '',
      costo: toNumber(row['Costo'], 0),
    };
  });
  
  return result.data;
}

/**
 * Unisce i dati delle rose con i calciatori per avere info complete
 */
export function mergeRoseWithCalciatori(rose: RosePlayer[], calciatori: Player[]): Player[] {
  const calciatoriMap = new Map<string, Player>();
  
  // Crea mappa per lookup veloce (nome normalizzato -> player)
  calciatori.forEach(p => {
    const key = normalizeName(p.nome).toLowerCase();
    calciatoriMap.set(key, p);
  });
  
  return rose.map(rp => {
    const key = normalizeName(rp.calciatore).toLowerCase();
    const fullPlayer = calciatoriMap.get(key);
    
    if (fullPlayer) {
      return {
        ...fullPlayer,
        ruolo: rp.ruolo, // usa il ruolo dalla rosa
        costo: rp.costo,
        owner: rp.fantaSquadra,
      };
    }
    
    // Se non troviamo il giocatore nei calciatori, creiamo un placeholder
    return {
      id: 0,
      nome: rp.calciatore,
      squadra: rp.squadra,
      ruolo: rp.ruolo,
      mantra: '',
      fuoriLista: rp.calciatore.includes('*'),
      under: null,
      pgv: 0,
      mv: 0,
      fm: 0,
      quot: 0,
      fvm: 0,
      costo: rp.costo,
      owner: rp.fantaSquadra,
    };
  });
}

/**
 * Filtra svincolati (giocatori senza owner)
 */
export function getSvincolati(calciatori: Player[]): Player[] {
  return calciatori.filter(p => !p.owner || p.owner.trim() === '');
}

/**
 * Filtra giocatori di una specifica fantasquadra
 */
export function getTeamPlayers(calciatori: Player[], teamName: string): Player[] {
  return calciatori.filter(p => p.owner === teamName);
}

/**
 * Ottiene lista unica di owner (fantasquadre)
 */
export function getUniqueOwners(calciatori: Player[]): string[] {
  const owners = new Set<string>();
  calciatori.forEach(p => {
    if (p.owner && p.owner.trim() !== '') {
      owners.add(p.owner);
    }
  });
  return Array.from(owners).sort();
}

/**
 * Parse lista_svincolati.toon (stesso schema di calciatori ma forzando owner vuoto e costo 0)
 */
export function parseSvincolati(content: string): Player[] {
  const players = parseCalciatori(content);
  return players.map(p => ({
    ...p,
    owner: '',
    costo: 0,
  }));
}

/**
 * Valida l'header di un file TOON per le colonne minime richieste
 */
export function validateToonHeader(content: string, requiredColumns: string[]): { valid: boolean; missing: string[] } {
  try {
    const lines = content.split('\n').filter(l => l.trim() !== '');
    if (lines.length === 0) {
      return { valid: false, missing: requiredColumns };
    }
    
    const cleanLine = lines[0].replace(/\r$/, '').trim();
    const match = cleanLine.match(/\{([^}]+)\}/);
    if (!match) {
      return { valid: false, missing: requiredColumns };
    }
    
    const columns = match[1].split(',').map(c => c.trim().toLowerCase());
    const missing = requiredColumns.filter(req => 
      !columns.some(col => col.toLowerCase() === req.toLowerCase())
    );
    
    return { valid: missing.length === 0, missing };
  } catch {
    return { valid: false, missing: requiredColumns };
  }
}

/**
 * Colonne minime richieste per file calciatori/svincolati
 */
export const REQUIRED_CALCIATORI_COLUMNS = ['#', 'Nome', 'Sq.', 'R.', 'R.MANTRA', 'PGv', 'MV', 'FM', 'QUOT.'];

/**
 * Colonne minime richieste per file rose
 */
export const REQUIRED_ROSE_COLUMNS = ['FantaSquadra', 'Ruolo', 'Calciatore', 'Squadra', 'Costo'];
