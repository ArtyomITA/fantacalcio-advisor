"""
Converte il file Excel dei calciatori in formato TOON (Token-Oriented Object Notation).

TOON è un formato ottimizzato per LLM che riduce i token del 30-60% rispetto a JSON:
- Header dichiarativo con [row_count]{colonne}
- Valori separati da virgola (stile CSV)
- Nessun bracket, quote o ripetizione di chiavi
"""
from pathlib import Path
import pandas as pd

ROOT = Path(__file__).parent

# Leggi il file Excel
df = pd.read_excel(ROOT / 'lista_calciatori_lista calciatori_classic_fanta-smagorico-orsetto-pooh.xlsx')

# Rimuovi la colonna "Fuori lista" se è tutta NaN o vuota
if df['Fuori lista'].isna().all():
    df = df.drop(columns=['Fuori lista'])

# Gestisci valori NaN trasformandoli in stringa vuota
df = df.fillna('')

# Ottieni lista colonne
columns = df.columns.tolist()
num_rows = len(df)

# Costruisci il formato TOON
# Header: calciatori[<row_count>]{<field1>,<field2>,...}:
header = f"calciatori[{num_rows}]{{{','.join(columns)}}}:"

# Costruisci le righe (valori separati da virgola)
rows = []
for _, row in df.iterrows():
    # Converti ogni valore in stringa e unisci con virgola
    # I valori che contengono virgole vengono quotati
    values = []
    for v in row:
        v_str = str(v) if v != '' else ''
        # Se il valore contiene una virgola, lo quotiamo
        if ',' in v_str:
            v_str = f'"{v_str}"'
        values.append(v_str)
    rows.append(','.join(values))

# Output TOON completo
toon_output = header + '\n' + '\n'.join(rows)

# Salva su file
output_path = ROOT / 'lista_calciatori.toon'
with open(output_path, 'w', encoding='utf-8') as f:
    f.write(toon_output)

print(f"✅ File TOON creato: {output_path}")
print(f"📊 Righe: {num_rows}")
print(f"📋 Colonne: {len(columns)}")
print(f"\n--- HEADER ---")
print(header)
print(f"\n--- PRIME 5 RIGHE ---")
for i, row in enumerate(rows[:5]):
    print(row)

# Confronto token (approssimativo)
import json
json_output = json.dumps(df.to_dict(orient='records'), ensure_ascii=False)
print(f"\n--- CONFRONTO DIMENSIONI ---")
print(f"JSON: {len(json_output):,} caratteri")
print(f"TOON: {len(toon_output):,} caratteri")
print(f"Risparmio: {100 - (len(toon_output) / len(json_output) * 100):.1f}%")
