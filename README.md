# ⚽ Fantacalcio Advisor (Asta di Riparazione)

Di **Adrian Ciprian Iancu** · [GitHub](https://github.com/ArtyomITA) · [Hugging Face](https://huggingface.co/adriandj3) · [LinkedIn](https://www.linkedin.com/in/adrian-ciprian-iancu-a2a477391) · [sito](https://artyomita.github.io/)

> **Un motore di analisi e raccomandazione multi-algoritmo per la gestione avanzata della rosa al Fantacalcio.**
> Da dati grezzi Excel a scoring AI-powered, in un'unica pipeline locale.

---

## 🧭 Cosa fa questo progetto

Fantacalcio Advisor trasforma export Excel da FC-Tool in una **Single Page Application interattiva** capace di:

- **Analizzare** la rosa di qualsiasi FantaSquadra con score calcolato in tempo reale
- **Identificare** automaticamente i giocatori da svincolare (fuori lista, score basso)
- **Suggerire** i migliori sostituti svincolati per ruolo, con delta-score immediato
- **Generare** una Shortlist 54 bilanciata (6P / 16D / 16C / 16A) da prendere all'asta
- **Eseguire** predizioni AI e simulazioni Monte Carlo sui fantapunti futuri *(in sviluppo)*
- **Esportare** raccomandazioni e shortlist in CSV

---

## 🏗️ Architettura

Il sistema è diviso in due layer distinti: una **pipeline Python** per il preprocessing dei dati e un **frontend React** come motore di analisi visiva e algoritmica.

```
┌──────────────────────────────────────────────────────────────────┐
│                    DATA PIPELINE  (Python)                       │
│                                                                  │
│   *.xlsx  ──▶  convert_to_toon.py       ──▶  lista_calciatori.toon │
│   *.xlsx  ──▶  convert_rose_to_toon.py  ──▶  rose.toon           │
│   *.xlsx  ──▶  convert_svincolati.py    ──▶  lista_svincolati.toon│
└─────────────────────────────┬────────────────────────────────────┘
                              │  .toon files → public/data/
                              ▼
┌──────────────────────────────────────────────────────────────────┐
│                   FRONTEND  (React + Vite + TypeScript)          │
│                                                                  │
│  ┌─────────────┐    ┌──────────────────────────────────────────┐ │
│  │ lib/toon.ts  │    │              SCORING ENGINE              │ │
│  │  (Parser)   │───▶│                                          │ │
│  │  TOON fmt   │    │  [NO_ALGO]  FM×w + MV×w + Quot×w + FVM×w│ │
│  └─────────────┘    │  [ALGO 1]   + xG, xA, titolarità,        │ │
│                     │             difficoltà calendario         │ │
│  ┌─────────────┐    │  [ALGO 2]   ML predictions (AI)          │ │
│  │ lib/types.ts │    │  [ALGO 3]   Monte Carlo simulation       │ │
│  │  Player      │    │  [ALGO 4]   Ensemble (tutti pesati)      │ │
│  │  ScoredPlayer│    └──────────────────┬───────────────────────┘ │
│  │  Weights     │                       │                         │
│  └─────────────┘    ┌──────────────────▼───────────────────────┐ │
│                     │          RECOMMENDATION ENGINE            │ │
│  ┌─────────────┐    │                                          │ │
│  │ lib/         │    │  findCandidatesToRelease()               │ │
│  │ leagueStore  │───▶│  generateRecommendations()              │ │
│  │ (state)      │    │  buildTop54Shortlist()                   │ │
│  └─────────────┘    │  exportToCSV()                           │ │
│                     └──────────────────┬───────────────────────┘ │
│                                        │                         │
│                     ┌──────────────────▼───────────────────────┐ │
│                     │               UI LAYER                    │ │
│                     │                                          │ │
│                     │  <Table />         ordinamento live      │ │
│                     │  <Filters />       ruolo/squadra/PGv     │ │
│                     │  <Controls />      slider pesi algo      │ │
│                     │  <Recommendations />  consigli svincolo  │ │
│                     │  <Shortlist />     top 54 asta           │ │
│                     │  <TeamStats />     riepilogo rosa        │ │
│                     │  <LeagueManager /> gestione squadre      │ │
│                     └──────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────────┘
```

---

## 📐 Formato TOON

**TOON (Token-Oriented Object Notation)** è un formato dati proprietario, ottimizzato per ridurre i token rispetto a JSON del ~40-60%. Struttura:

```
nomeArray[N]{col1,col2,col3}:
val1,val2,val3
val1,val2,val3
```

Il parser in [`fantacalcio-advisor/src/lib/toon.ts`](fantacalcio-advisor/src/lib/toon.ts) lo trasforma in array TypeScript tipizzati (`Player[]`, `RosePlayer[]`).

---

## ⚙️ Formula di Scoring (NO_ALGO: Base)

```
score = FM × wFM + MV × wMV + QUOT × wQuot + FVM × wFVM

penalty_pgv      = clamp((5 - PGv) / 5, 0, 1) × penaltyLowPGv   # solo se PGv < 5
penalty_fl       = fuoriLista ? penaltyFuoriLista : 0

finalScore = score − penalty_pgv − penalty_fl
```

Pesi default: `wFM=1.0 | wMV=0.15 | wQuot=0.03 | wFVM=0.005 | penLowPGv=1.2 | penFL=2.0`

Tutti i pesi sono modificabili in tempo reale via slider nella UI.

---

## 🤖 Algoritmi Implementati

| #  | Nome                            | Status              | Descrizione                                                               |
| -- | ------------------------------- | ------------------- | ------------------------------------------------------------------------- |
|, | **NO_ALGO**               | ✅ Produzione       | Score lineare base (FM + MV + Quot + FVM)                                 |
| 1  | **ALGO 1, Advanced**    | 🔶 Struttura pronta | Integra xG, xA, probabilità titolarità, difficoltà calendario          |
| 2  | **ALGO 2, AI/ML**       | 🟡 Mock attivo      | Predizioni fantapunti futuri con modello AI (ora: simulazione statistica) |
| 3  | **ALGO 3, Monte Carlo** | 🟡 Stub             | Ottimizzazione combinatoria con simulazione stocastica                    |
| 4  | **ALGO 4, Ensemble**    | 🔴 Non iniziato     | Combina i 3 algoritmi con pesi configurabili                              |

---

## 🛠️ Tecnologie

| Layer                   | Stack                                                       |
| ----------------------- | ----------------------------------------------------------- |
| **Frontend**      | React 19, TypeScript 5.9, Vite 7                            |
| **Stato app**     | Custom store (`leagueStore.ts`), niente Redux o Zustand |
| **Dati**          | Formato TOON custom, parser TypeScript nativo               |
| **Data Pipeline** | Python 3.11+, pandas, openpyxl, pathlib                     |
| **Styling**       | CSS Modules per componente                                  |
| **Build**         | Vite,`tsc` strict mode                                    |
| **Deploy**        | Locale (SPA statica, nessun backend)                        |

---

## 📁 Struttura Repository

```
asta rip/
├── convert_to_toon.py          # Excel calciatori → lista_calciatori.toon
├── convert_rose_to_toon.py     # Excel rose       → rose.toon
├── convert_svincolati_to_toon.py # Excel svincolati → lista_svincolati.toon
├── read_excel.py               # Utility: ispezione rapida Excel
│
└── fantacalcio-advisor/        # SPA React
    ├── public/data/            # .toon serviti staticamente
    ├── src/
    │   ├── lib/
    │   │   ├── toon.ts         # Parser TOON
    │   │   ├── types.ts        # Tipi dati + AlgorithmType enum
    │   │   ├── scoring.ts      # Formula scoring + penalty
    │   │   ├── reco.ts         # Recommendation engine + Top54
    │   │   ├── evaluation.ts   # Valutazione avanzata giocatori
    │   │   ├── simulation.ts   # Monte Carlo (ALGO 3)
    │   │   ├── mlClient.ts     # ML client (ALGO 2, ora mock)
    │   │   └── leagueStore.ts  # State management
    │   └── components/         # UI React (Table, Filters, Controls, ...)
    └── docs/
        └── STRATEGIE_E_ALGORITMI.md  # Documentazione tecnica interna
```

---

## 🚀 Quick Start

```bash
# 1. Genera i file TOON dai tuoi Excel (dalla root)
python convert_to_toon.py
python convert_rose_to_toon.py
python convert_svincolati_to_toon.py

# 2. Copia i .toon in public/data/ (o lascia che i converter lo facciano)

# 3. Avvia il frontend
cd fantacalcio-advisor
npm install
npm run dev
# → http://localhost:5173
```

---

## 📊 Stato del Progetto

```
[###########░░░░░░░░░░░░░░░░░░░░░░░░░░░░]  ~30%
```

### ✅ Completato

- [X] Pipeline dati: Excel → TOON (Python)
- [X] Parser TOON TypeScript
- [X] Modello dati completo (`Player`, `ScoredPlayer`, `ScoringWeights`)
- [X] Score base configurabile (NO_ALGO) con penalty PGv e FuoriLista
- [X] Tabella giocatori con sorting multi-colonna
- [X] Filtri per ruolo, squadra, PGv minimo, esclusione fuori lista, ricerca full-text
- [X] Recommendation engine (candidati da svincolare + top 5 sostituzioni)
- [X] Shortlist 54 bilanciata per aste di riparazione
- [X] Export CSV (raccomandazioni e shortlist)
- [X] TeamStats: riepilogo rosa con composizione ruoli
- [X] UI slider pesi algoritmo in tempo reale
- [X] Struttura algoritmi ALGO 1-4 definita (types, enum, interfacce)
- [X] Mock ML client per ALGO 2 (predizioni simulate)

### 🔶 In Corso / Parziale

- [ ] **ALGO 1**: logica avanzata xG/xA scritta ma senza dati reali da alimentarla
- [ ] **ALGO 2**: infrastruttura pronta, manca il backend ML reale (ora tutto simulato)
- [ ] **ALGO 3**: stub Monte Carlo, logica di simulazione da completare
- [ ] **LeagueManager**: gestione multi-squadra avanzata

### ❌ Non Iniziato

- [ ] **ALGO 4 Ensemble**: combinatore multi-algoritmo con pesi configurabili
- [ ] Integrazione dati xG/xA da sorgenti esterne (FBref, Understat, ...)
- [ ] Ponderazione calendario (difficoltà prossime N giornate)
- [ ] Storico multi-stagione con decay temporale
- [ ] Backend ML reale (endpoint API + modello addestrato)
- [ ] Stima prezzo asta con budget constraint
- [ ] Confronto side-by-side giocatori
- [ ] Alert infortuni da fonti esterne
- [ ] Simulazione riparazione con vincoli di budget

---

## 🎯 Quest Finale

L'obiettivo è un **sistema di gestione del Fantacalcio completamente AI-powered**:

> _Data una rosa e un budget di riparazione, il sistema deve identificare autonomamente il set ottimale di svincoli e acquisti, combinando score statistico (ALGO 1), predizioni ML sui fantapunti futuri (ALGO 2), simulazione stocastica delle partite (ALGO 3) e consenso ensemble (ALGO 4), rispettando i vincoli di rosa (6P/8D/8C/6A) e budget d'asta._

Siamo al **~30% della roadmap**: la base solida c'è (dati, scoring, UI, raccomandazioni), ma il cuore AI del progetto (ALGO 2 reale, ALGO 3 completo, ALGO 4 ensemble) è ancora tutto da costruire.

---
