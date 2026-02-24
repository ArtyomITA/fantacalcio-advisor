# Strategie e Algoritmi – Fantacalcio Advisor

Documentazione tecnica interna per sviluppatori e iterazioni future sull'algoritmo.

---

## 1. Scopo della Webapp

**Fantacalcio Advisor** è una Single Page Application React per:

| Output | Descrizione |
|--------|-------------|
| **Analisi Rosa** | Visualizza tutti i giocatori di una FantaSquadra con score calcolato |
| **Svincolati** | Mostra giocatori liberi sul mercato con score e filtri |
| **Consigli di Riparazione** | Suggerisce chi svincolare e chi acquistare al suo posto |
| **Shortlist 54** | Lista bilanciata dei migliori 54 svincolati (6P/16D/16C/16A) |
| **Export CSV** | Esportazione raccomandazioni e shortlist |

L'utente può:
- Selezionare la squadra da analizzare (dropdown)
- Regolare i pesi dell'algoritmo via slider
- Filtrare per ruolo, squadra SerieA, PGv minimo
- Cercare giocatori per nome/squadra/ruolo

---

## 2. Origine Dati e Formato .toon

### 2.1 Cos'è TOON?

TOON (Token-Oriented Object Notation) è un formato proprietario usato da FC-Tool per esportare liste.

**Struttura:**
```
nomeArray[N]{col1,col2,...}:
riga1_val1,riga1_val2,...
riga2_val1,riga2_val2,...
```

**Esempio reale:**
```
lista_calciatori[500]{#,Nome,Fuori lista,Sq.,Under,R.,R.MANTRA,PGv,MV,FM,FVM/1000,QUOT.,FantaSquadra,Costo}:
1,Maignan,,Milan,,P,POR,20,6.50,6.30,0,35,,0
2,Sommer,,Inter,,P,POR,22,6.45,6.20,0,28,,0
```

### 2.2 File Utilizzati

| File | Contenuto |
|------|-----------|
| `lista_calciatori.toon` | Tutti i calciatori con statistiche |
| `lista_svincolati.toon` | Solo giocatori senza owner |
| `rose.toon` | Assegnazioni giocatore → FantaSquadra + costo |

### 2.3 Pipeline di Parsing

Implementata in **[lib/toon.ts](../src/lib/toon.ts)**:

| Funzione | Scopo |
|----------|-------|
| `parseHeader(line)` | Estrae nome array, count, lista colonne dall'header |
| `parseCSVLine(line)` | Split robusto gestendo virgole dentro quote |
| `normalizeName(name)` | Rimuove asterisco finale (marker fuori lista) |
| `toNumber(val, default)` | Conversione stringa → numero con fallback |
| `mapRuolo(r)` | Mappa "P"/"D"/"C"/"A" al tipo TypeScript |
| `parseToon<T>(content, mapper)` | Parser generico TOON con row mapper custom |
| `parseCalciatori(content)` | Wrapper per lista calciatori → `Player[]` |
| `parseRose(content)` | Wrapper per rose → `RosePlayer[]` |

### 2.4 Merge Rose con Calciatori

La funzione `mergeRoseWithCalciatori(rose, calciatori)`:

1. Crea una mappa `nome.toLowerCase() → Player` dai calciatori
2. Per ogni entry in rose:
   - Cerca il giocatore nella mappa
   - Se trovato: copia tutti i dati + sovrascrive `ruolo`, `costo`, `owner`
   - Se non trovato: crea placeholder con dati minimi (MV=0, FM=0, ecc.)
3. Restituisce array `Player[]` con owner e costo valorizzati

**Nota:** Il ruolo dalla rosa ha priorità su quello del calciatore (può differire).

---

## 3. Modello Dati

Definito in **[lib/types.ts](../src/lib/types.ts)**:

### 3.1 Player (Giocatore Base)

```typescript
interface Player {
  id: number;           // ID univoco
  nome: string;         // Nome giocatore
  squadra: string;      // Squadra SerieA (Milan, Inter, ...)
  ruolo: 'P'|'D'|'C'|'A'; // Ruolo singolo
  mantra: string;       // Ruolo Mantra (POR, DC, M, ...)
  fuoriLista: boolean;  // Se true, è fuori lista
  under: number|null;   // Anno nascita se under
  pgv: number;          // Partite Giocate Voto
  mv: number;           // Media Voto
  fm: number;           // FantaMedia
  quot: number;         // Quotazione attuale
  fvm: number;          // FVM/1000
  costo: number;        // Costo asta (0 se svincolato)
  owner: string;        // FantaSquadra proprietaria ("" se svincolato)
}
```

### 3.2 ScoredPlayer (Con Score)

Estende `Player` con:

```typescript
interface ScoredPlayer extends Player {
  score: number;        // Score base (prima delle penalty)
  finalScore: number;   // Score finale (dopo penalty)
  penalties: {
    lowPGv: number;     // Penalità per PGv basso
    fuoriLista: number; // Penalità se fuori lista
  };
}
```

### 3.3 ScoringWeights (Pesi Algoritmo)

```typescript
interface ScoringWeights {
  wFM: number;              // Peso FantaMedia (default: 1.0)
  wMV: number;              // Peso Media Voto (default: 0.15)
  wQuot: number;            // Peso Quotazione (default: 0.03)
  wFVM: number;             // Peso FVM/1000 (default: 0.005)
  penaltyLowPGv: number;    // Penalità PGv < 5 (default: 1.2)
  penaltyFuoriLista: number;// Penalità fuori lista (default: 2.0)
}
```

### 3.4 Recommendation (Consiglio)

```typescript
interface Recommendation {
  toRelease: ScoredPlayer;        // Giocatore da svincolare
  replacements: ScoredPlayer[];   // Top 5 sostituti
  deltaScore: number;             // Miglioramento score col migliore
}
```

---

## 4. Scoring

Implementato in **[lib/scoring.ts](../src/lib/scoring.ts)**.

### 4.1 Formula Base

```
calculateBaseScore(player, weights) =
    FM × wFM + MV × wMV + QUOT × wQuot + FVM × wFVM
```

Con pesi default:
- **wFM = 1.0** → La FantaMedia è il fattore dominante
- **wMV = 0.15** → Media Voto contribuisce marginalmente
- **wQuot = 0.03** → Quotazione come proxy di valore percepito
- **wFVM = 0.005** → FVM/1000 minimo impatto

### 4.2 Penalty PGv Basso

```
calculateLowPGvPenalty(pgv, weights) =
    if pgv >= 5: 0
    else: clamp((5 - pgv) / 5, 0, 1) × penaltyLowPGv
```

**Razionale:** Giocatori con < 5 partite sono statisticamente incerti. La penalità scala linearmente:
- PGv=0 → penalità massima (1.2 default)
- PGv=4 → penalità 20% del massimo
- PGv≥5 → nessuna penalità

### 4.3 Penalty Fuori Lista

```
calculateFuoriListaPenalty(fuoriLista, weights) =
    fuoriLista ? penaltyFuoriLista : 0
```

**Razionale:** Un giocatore fuori lista è praticamente invendibile e potrebbe non giocare mai. Penalità fissa di 2.0 default.

### 4.4 Score Finale

```
calculateFinalScore(player, weights) =
    baseScore - lowPGvPenalty - fuoriListaPenalty
```

Il `finalScore` è quello usato per ordinamenti e confronti.

### 4.5 Controllo UI dei Pesi

L'utente può modificare tutti i pesi tramite slider in `Controls.tsx`. I valori vengono passati a `calculateFinalScore()` ad ogni cambio, e le tabelle si aggiornano in tempo reale.

---

## 5. Filtri e Sorting (UI Pipeline)

### 5.1 Filtri Disponibili

| Filtro | Funzione | Descrizione |
|--------|----------|-------------|
| Ruolo | `filterByRuolo(players, 'P'|'D'|'C'|'A'|'all')` | Filtra per ruolo singolo |
| Squadra | `filterBySquadra(players, squadra)` | Filtra per squadra SerieA |
| PGv Min | `filterByPGv(players, minPGv)` | Solo giocatori con PGv ≥ soglia |
| Escludi FL | `excludeFuoriLista(players)` | Rimuove fuori lista |
| Ricerca | `filterBySearch(players, term)` | Cerca in nome/squadra/mantra |

### 5.2 Ordinamento

| Funzione | Descrizione |
|----------|-------------|
| `sortByScore(players, asc)` | Ordina per `finalScore` |
| `sortByProperty(players, key, asc)` | Ordina per qualsiasi proprietà |

L'UI permette click su header colonna per cambiare ordinamento.

### 5.3 Export CSV

Implementato in **[lib/reco.ts](../src/lib/reco.ts)**:

- `exportRecommendationsToCSV(recommendations)` → CSV con svincoli e sostituti
- `exportShortlistToCSV(shortlist)` → CSV della TOP 54

---

## 6. Consigli di Riparazione

Implementato in **[lib/reco.ts](../src/lib/reco.ts)**.

### 6.1 Trova Candidati Svincolo

`findCandidatesToRelease(teamPlayers, maxPerRuolo, keepGKPackage)`

**Algoritmo:**

1. **Prima priorità:** Tutti i giocatori `fuoriLista = true`
2. **Seconda priorità:** Peggiori per score (ordinati crescente)
3. **Esclusioni:**
   - Se `keepGKPackage = true`, protegge pacchetti portieri (2+ P stesso club)
4. **Limiti:** Max `maxPerRuolo` candidati per ruolo (default: 3)
5. **Output:** Lista unificata ordinata per score crescente (peggiori prima)

### 6.2 Genera Raccomandazioni

`generateRecommendations(candidates, svincolati, topN)`

Per ogni candidato:
1. Trova i migliori `topN` svincolati dello stesso ruolo
2. Calcola `deltaScore = bestReplacement.finalScore - candidate.finalScore`
3. Costruisce oggetto `Recommendation`

### 6.3 Prioritario

Un consiglio è marcato **"PRIORITARIO"** se `toRelease.fuoriLista = true`.
Questi giocatori dovrebbero essere svincolati prima degli altri.

---

## 7. Shortlist 54

`buildTop54Shortlist(svincolati, weights)` in **[lib/reco.ts](../src/lib/reco.ts)**:

### 7.1 Quote per Ruolo

| Ruolo | Quota |
|-------|-------|
| P (Portieri) | 6 |
| D (Difensori) | 16 |
| C (Centrocampisti) | 16 |
| A (Attaccanti) | 16 |
| **Totale** | **54** |

### 7.2 Criteri di Selezione

1. Calcola score per tutti gli svincolati
2. Esclude fuori lista (`excludeFuoriLista`)
3. Per ogni ruolo:
   - Ordina per `finalScore` decrescente
   - Prende i top N secondo la quota
4. Combina in lista finale

---

## 8. Glossario Termini

| Termine | Significato |
|---------|-------------|
| **PGv** | Partite Giocate con Voto - numero di partite in cui il giocatore ha ricevuto un voto |
| **MV** | Media Voto - media dei voti ricevuti nelle partite giocate |
| **FM** | FantaMedia - media voto inclusiva di bonus/malus (gol, assist, ammonizioni...) |
| **Quot** | Quotazione - valore di mercato attuale del giocatore |
| **FVM** | FantaValore Medio - indicatore proprietario diviso per 1000 |
| **Fuori Lista** | Giocatore escluso dalla lista ufficiale della squadra SerieA (non può giocare) |
| **NEW** | Giocatore con under < 23 (giovane promessa) |
| **Owner** | FantaSquadra proprietaria del giocatore |

---

## 9. Limitazioni e TODO Futuri

### 9.1 Limitazioni Attuali

| Limitazione | Impatto |
|-------------|---------|
| PGv basso per nuovi acquisti | Score impreciso per giocatori appena arrivati in SerieA |
| No minuti giocati | Non distingue titolari da subentrati |
| No gol/assist/xG | Score non considera produttività offensiva diretta |
| No calendario/difficoltà | Non valuta partite facili vs difficili in arrivo |
| No storico stagioni | Valutazione solo su dati correnti |
| No prezzo asta atteso | Shortlist non considera accessibilità economica |

### 9.2 Possibili Upgrade (Non Implementati)

- [ ] **Integrazione xG/xA** da fonti statistiche
- [ ] **Ponderazione calendario** per le prossime N giornate
- [ ] **Storico multi-stagione** con decay temporale
- [ ] **Stima prezzo asta** basata su quotazioni e trend
- [ ] **Simulazione riparazione** con budget constraint
- [ ] **Confronto side-by-side** tra giocatori
- [ ] **Alert infortuni** da fonti esterne
- [ ] **Machine Learning** per predizione FM future

---

## 10. Riferimenti Codice

| Funzione | File | Linea |
|----------|------|-------|
| `calculateBaseScore` | lib/scoring.ts | ~17 |
| `calculateFinalScore` | lib/scoring.ts | ~42 |
| `findCandidatesToRelease` | lib/reco.ts | ~37 |
| `generateRecommendations` | lib/reco.ts | ~95 |
| `buildTop54Shortlist` | lib/reco.ts | ~117 |
| `parseCalciatori` | lib/toon.ts | ~109 |
| `mergeRoseWithCalciatori` | lib/toon.ts | ~161 |
| `DEFAULT_WEIGHTS` | lib/types.ts | ~56 |

---

*Documento aggiornato: Febbraio 2026*
