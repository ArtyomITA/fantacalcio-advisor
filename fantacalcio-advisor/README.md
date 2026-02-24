# Fantacalcio Advisor ⚽

Web app locale per analizzare la rosa di una FantaSquadra, visualizzare svincolati e ricevere consigli di riparazione.

## 🚀 Quick Start

```bash
# Installa dipendenze
npm install

# Avvia in sviluppo
npm run dev
```

Poi apri http://localhost:5173 nel browser.

## 📊 Funzionalità

### Vista Principale
- **Analisi Rosa**: Tabella con tutti i giocatori della squadra selezionata
- **Svincolati**: Giocatori liberi disponibili sul mercato
- **Filtri**: Per ruolo, squadra, PGv minimo, esclusione fuori lista
- **Ordinamento**: Per FM, MV, PGv, costo, score

### Consigli di Riparazione
L'algoritmo analizza la rosa e suggerisce:
- **Chi svincolare**: Priorità a fuori lista, poi score più basso
- **Chi prendere**: Top 5 sostituti per ruolo ordinati per delta score

### Shortlist 54
Lista bilanciata dei migliori 54 svincolati:
- 6 Portieri
- 16 Difensori  
- 16 Centrocampisti
- 16 Attaccanti

## ⚙️ Configurazione

### Pesi Algoritmo
Puoi modificare i pesi dello scoring:
- `wFM`: Peso FantaMedia (default: 1.0)
- `wMV`: Peso Media Voto (default: 0.15)
- `wQuot`: Peso Quotazione (default: 0.03)
- `wFVM`: Peso FVM/1000 (default: 0.005)
- `penaltyLowPGv`: Penalità per poche partite (default: 1.2)
- `penaltyFuoriLista`: Penalità fuori lista (default: 2.0)

### Formula Score
```
score = FM * wFM + MV * wMV + QUOT * wQuot + FVM * wFVM
penaltyLowPGv = clamp((5 - PGv) / 5, 0, 1) * penaltyLowPGv
penaltyFuoriLista = fuoriLista ? penaltyFuoriLista : 0
finalScore = score - penaltyLowPGv - penaltyFuoriLista
```

## 📁 Struttura File

```
fantacalcio-advisor/
├── public/
│   └── data/
│       ├── lista_calciatori.toon
│       ├── lista_svincolati.toon
│       └── rose.toon
├── src/
│   ├── lib/
│   │   ├── types.ts      # Modelli dati
│   │   ├── toon.ts       # Parser TOON
│   │   ├── scoring.ts    # Sistema scoring
│   │   └── reco.ts       # Recommendation engine
│   ├── components/
│   │   ├── Table.tsx     # Tabella riusabile
│   │   ├── Controls.tsx  # Controlli globali
│   │   ├── Filters.tsx   # Filtri tabelle
│   │   ├── Recommendations.tsx
│   │   ├── Shortlist.tsx
│   │   └── TeamStats.tsx
│   ├── App.tsx
│   └── main.tsx
└── README.md
```

## � Documentazione

Per dettagli su algoritmi, scoring e strategie:
- **[docs/STRATEGIE_E_ALGORITMI.md](docs/STRATEGIE_E_ALGORITMI.md)** - Documentazione tecnica completa

## �📝 Formato TOON

I file `.toon` hanno questa struttura:
```
nomeArray[N]{col1,col2,...}:
valore1,valore2,...
valore1,valore2,...
```

Esempio:
```
calciatori[654]{#,Nome,Sq.,R.,...}:
2764,Martinez L.,Inter,A,...
```

## 🎨 Legenda UI

- 🟢 Score alto (≥8)
- 🟡 Score medio (6-8)  
- 🔴 Score basso (<6)
- 🟣 NEW: Giocatore con poche partite ma alta quotazione
- ⚠️ FL: Fuori lista (trasferito, non più in campionato)

## 📥 Export

Puoi esportare in CSV:
- Le raccomandazioni di riparazione
- La shortlist 54

## 🛠️ Tech Stack

- React 18
- TypeScript
- Vite
- CSS puro (no framework)
