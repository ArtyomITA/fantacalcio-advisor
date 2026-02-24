"""
Converte il file Excel delle rose in formato TOON.
Il file ha una struttura particolare con più squadre affiancate in colonne.
"""
from pathlib import Path
import pandas as pd
import json
import re

ROOT = Path(__file__).parent

# Leggi il file Excel senza header
df = pd.read_excel(
    ROOT / 'Rose_fanta-smagorico-orsetto-pooh.xlsx',
    header=None
)

# Lista per raccogliere tutti i calciatori
all_players = []

# Funzione per estrarre i calciatori da un blocco (colonne 0-3 o 5-8)
def extract_team_block(df, col_start, col_end):
    """Estrae i calciatori da un blocco di colonne."""
    team_name = None
    crediti_residui = None
    players = []
    
    for idx, row in df.iterrows():
        cell0 = row.iloc[col_start]
        cell1 = row.iloc[col_start + 1] if col_start + 1 <= col_end else None
        cell2 = row.iloc[col_start + 2] if col_start + 2 <= col_end else None
        cell3 = row.iloc[col_start + 3] if col_start + 3 <= col_end else None
        
        # Controlla se è un nome squadra (non ha Ruolo come header)
        if pd.notna(cell0) and pd.isna(cell1) and pd.isna(cell2):
            # Potrebbe essere il nome della squadra o info crediti
            text = str(cell0).strip()
            if text.startswith('Crediti Residui:'):
                crediti_residui = text.replace('Crediti Residui:', '').strip()
                # Salva i calciatori accumulati per questa squadra
                for p in players:
                    p['Crediti_Residui'] = crediti_residui
                players = []
                team_name = None
            elif text not in ['Ruolo', 'NaN', ''] and not text.startswith('http') and not text.startswith('*') and not text.startswith('Rose lega'):
                team_name = text
                crediti_residui = None
        
        # Controlla se è una riga header (Ruolo, Calciatore, Squadra, Costo)
        elif str(cell0).strip() == 'Ruolo':
            continue
        
        # Controlla se è una riga con un calciatore (P, D, C, A)
        elif pd.notna(cell0) and str(cell0).strip() in ['P', 'D', 'C', 'A'] and pd.notna(cell1):
            player = {
                'FantaSquadra': team_name,
                'Ruolo': str(cell0).strip(),
                'Calciatore': str(cell1).strip() if pd.notna(cell1) else '',
                'Squadra': str(cell2).strip() if pd.notna(cell2) else '',
                'Costo': cell3 if pd.notna(cell3) else 0
            }
            players.append(player)
            all_players.append(player)
    
    return players

# Estrai i blocchi (colonne 0-3 per prima squadra, 5-8 per seconda squadra in ogni riga)
extract_team_block(df, 0, 3)
extract_team_block(df, 5, 8)

# Converti in DataFrame per manipolazione più facile
players_df = pd.DataFrame(all_players)

# Ordina per FantaSquadra e poi per Ruolo
role_order = {'P': 1, 'D': 2, 'C': 3, 'A': 4}
players_df['RuoloOrd'] = players_df['Ruolo'].map(role_order)
players_df = players_df.sort_values(['FantaSquadra', 'RuoloOrd']).reset_index(drop=True)
players_df = players_df.drop(columns=['RuoloOrd'])

# Costruisci il formato TOON
columns = ['FantaSquadra', 'Ruolo', 'Calciatore', 'Squadra', 'Costo']
num_rows = len(players_df)

header = f"rose[{num_rows}]{{{','.join(columns)}}}:"

# Costruisci le righe
rows = []
for _, row in players_df.iterrows():
    values = []
    for col in columns:
        v = row[col]
        v_str = str(v) if pd.notna(v) and v != '' else ''
        # Costo: converti in intero se possibile
        if col == 'Costo' and v_str:
            try:
                v_str = str(int(float(v_str)))
            except:
                pass
        if ',' in v_str:
            v_str = f'"{v_str}"'
        values.append(v_str)
    rows.append(','.join(values))

# Output TOON completo
toon_output = header + '\n' + '\n'.join(rows)

# Salva su file
output_path = ROOT / 'rose.toon'
with open(output_path, 'w', encoding='utf-8') as f:
    f.write(toon_output)

print(f"✅ File TOON creato: {output_path}")
print(f"📊 Righe (calciatori): {num_rows}")
print(f"📋 Colonne: {len(columns)}")
print(f"\n--- HEADER ---")
print(header)
print(f"\n--- PRIME 10 RIGHE ---")
for row in rows[:10]:
    print(row)

# Mostra le squadre trovate
squadre = players_df['FantaSquadra'].unique()
print(f"\n--- SQUADRE TROVATE ({len(squadre)}) ---")
for sq in squadre:
    count = len(players_df[players_df['FantaSquadra'] == sq])
    print(f"  {sq}: {count} calciatori")

# Confronto dimensioni
json_output = json.dumps(players_df.to_dict(orient='records'), ensure_ascii=False)
print(f"\n--- CONFRONTO DIMENSIONI ---")
print(f"JSON: {len(json_output):,} caratteri")
print(f"TOON: {len(toon_output):,} caratteri")
print(f"Risparmio: {100 - (len(toon_output) / len(json_output) * 100):.1f}%")
