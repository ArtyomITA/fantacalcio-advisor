from pathlib import Path
import pandas as pd

ROOT = Path(__file__).parent

df = pd.read_excel(ROOT / 'lista_calciatori_lista calciatori_classic_fanta-smagorico-orsetto-pooh.xlsx')
print(df.head(20).to_string())
print('\n--- COLONNE ---')
print(df.columns.tolist())
print('\n--- SHAPE ---')
print(df.shape)
