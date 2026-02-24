"""
Converte il file Excel degli svincolati in formato TOON.
"""
from pathlib import Path
import pandas as pd
import json

ROOT = Path(__file__).parent

# Leggi il file Excel
df = pd.read_excel(ROOT / 'lista_calciatori_svincolati_classic_fanta-smagorico-orsetto-pooh.xlsx')

# Gestisci valori NaN trasformandoli in stringa vuota
df = df.fillna('')

# Ottieni lista colonne
columns = df.columns.tolist()
num_rows = len(df)

# Costruisci il formato TOON
header = f"svincolati[{num_rows}]{{{','.join(columns)}}}:"

# Costruisci le righe
rows = []
for _, row in df.iterrows():
    values = []
    for v in row:
        v_str = str(v) if v != '' else ''
        if ',' in v_str:
            v_str = f'"{v_str}"'
        values.append(v_str)
    rows.append(','.join(values))

# Output TOON completo
toon_output = header + '\n' + '\n'.join(rows)

# Salva su file
output_path = ROOT / 'lista_svincolati.toon'
with open(output_path, 'w', encoding='utf-8') as f:
    f.write(toon_output)

print(f"✅ File TOON creato: {output_path}")
print(f"📊 Righe: {num_rows}")
print(f"📋 Colonne: {len(columns)}")
print(f"\n--- HEADER ---")
print(header)
print(f"\n--- PRIME 5 RIGHE ---")
for row in rows[:5]:
    print(row)

# Confronto dimensioni
json_output = json.dumps(df.to_dict(orient='records'), ensure_ascii=False)
print(f"\n--- CONFRONTO DIMENSIONI ---")
print(f"JSON: {len(json_output):,} caratteri")
print(f"TOON: {len(toon_output):,} caratteri")
print(f"Risparmio: {100 - (len(toon_output) / len(json_output) * 100):.1f}%")
