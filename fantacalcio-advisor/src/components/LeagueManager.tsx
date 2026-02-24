/**
 * LeagueManager - Componente per gestione campionati
 * 
 * Features:
 * - Dropdown selezione campionato
 * - Wizard creazione nuovo campionato
 * - Upload aggiornamento svincolati
 * - Upload aggiornamento completo
 */

import React, { useState, useRef, useCallback } from 'react';
import { League, LeagueId } from '../lib/types';
import { 
  addLeagueFromToon, 
  updateLeagueSvincolati, 
  updateLeagueAll,
  deleteLeague,
  createDemoLeague 
} from '../lib/leagueStore';
import { 
  validateToonHeader, 
  REQUIRED_CALCIATORI_COLUMNS, 
  REQUIRED_ROSE_COLUMNS 
} from '../lib/toon';
import './LeagueManager.css';

interface LeagueManagerProps {
  leagues: League[];
  selectedLeagueId: LeagueId | null;
  onLeagueChange: (leagueId: LeagueId | null) => void;
  onLeagueCreated: (leagueId: LeagueId) => void;
  onLeagueUpdated: () => void;
  onLeagueDeleted: (leagueId: LeagueId) => void;
}

type ModalType = 'none' | 'create' | 'updateSvincolati' | 'updateAll' | 'delete';

export function LeagueManager({
  leagues,
  selectedLeagueId,
  onLeagueChange,
  onLeagueCreated,
  onLeagueUpdated,
  onLeagueDeleted,
}: LeagueManagerProps) {
  const [modalType, setModalType] = useState<ModalType>('none');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Refs per file inputs
  const calciatoriRef = useRef<HTMLInputElement>(null);
  const roseRef = useRef<HTMLInputElement>(null);
  const svincolatiRef = useRef<HTMLInputElement>(null);
  const svincolatiUpdateRef = useRef<HTMLInputElement>(null);
  
  // State per form creazione
  const [newLeagueName, setNewLeagueName] = useState('');
  
  // Legge il contenuto di un file
  const readFile = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error(`Errore lettura file: ${file.name}`));
      reader.readAsText(file);
    });
  };
  
  // Valida un file TOON
  const validateFile = (content: string, requiredColumns: string[], fileName: string): void => {
    const { valid, missing } = validateToonHeader(content, requiredColumns);
    if (!valid) {
      throw new Error(`File ${fileName} non valido. Colonne mancanti: ${missing.join(', ')}`);
    }
  };
  
  // Creazione nuovo campionato
  const handleCreateLeague = useCallback(async () => {
    if (!newLeagueName.trim()) {
      setError('Inserisci un nome per il campionato');
      return;
    }
    
    const calciatoriFile = calciatoriRef.current?.files?.[0];
    const roseFile = roseRef.current?.files?.[0];
    const svincolatiFile = svincolatiRef.current?.files?.[0];
    
    if (!calciatoriFile) {
      setError('Seleziona il file lista_calciatori.toon');
      return;
    }
    if (!roseFile) {
      setError('Seleziona il file rose.toon');
      return;
    }
    
    setIsLoading(true);
    setError(null);
    
    try {
      const calciatoriContent = await readFile(calciatoriFile);
      const roseContent = await readFile(roseFile);
      const svincolatiContent = svincolatiFile ? await readFile(svincolatiFile) : undefined;
      
      // Valida files
      validateFile(calciatoriContent, REQUIRED_CALCIATORI_COLUMNS, 'Calciatori');
      validateFile(roseContent, REQUIRED_ROSE_COLUMNS, 'Rose');
      if (svincolatiContent) {
        validateFile(svincolatiContent, REQUIRED_CALCIATORI_COLUMNS, 'Svincolati');
      }
      
      const leagueId = addLeagueFromToon(
        newLeagueName.trim(),
        calciatoriContent,
        roseContent,
        svincolatiContent
      );
      
      setModalType('none');
      setNewLeagueName('');
      onLeagueCreated(leagueId);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Errore creazione campionato');
    } finally {
      setIsLoading(false);
    }
  }, [newLeagueName, onLeagueCreated]);
  
  // Aggiornamento svincolati
  const handleUpdateSvincolati = useCallback(async () => {
    if (!selectedLeagueId) {
      setError('Nessun campionato selezionato');
      return;
    }
    
    const svincolatiFile = svincolatiUpdateRef.current?.files?.[0];
    if (!svincolatiFile) {
      setError('Seleziona il file lista_svincolati.toon');
      return;
    }
    
    setIsLoading(true);
    setError(null);
    
    try {
      const content = await readFile(svincolatiFile);
      validateFile(content, REQUIRED_CALCIATORI_COLUMNS, 'Svincolati');
      
      updateLeagueSvincolati(selectedLeagueId, content);
      
      setModalType('none');
      onLeagueUpdated();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Errore aggiornamento svincolati');
    } finally {
      setIsLoading(false);
    }
  }, [selectedLeagueId, onLeagueUpdated]);
  
  // Aggiornamento completo
  const handleUpdateAll = useCallback(async () => {
    if (!selectedLeagueId) {
      setError('Nessun campionato selezionato');
      return;
    }
    
    const calciatoriFile = calciatoriRef.current?.files?.[0];
    const roseFile = roseRef.current?.files?.[0];
    const svincolatiFile = svincolatiRef.current?.files?.[0];
    
    if (!calciatoriFile || !roseFile) {
      setError('Seleziona almeno calciatori e rose');
      return;
    }
    
    setIsLoading(true);
    setError(null);
    
    try {
      const calciatoriContent = await readFile(calciatoriFile);
      const roseContent = await readFile(roseFile);
      const svincolatiContent = svincolatiFile ? await readFile(svincolatiFile) : undefined;
      
      validateFile(calciatoriContent, REQUIRED_CALCIATORI_COLUMNS, 'Calciatori');
      validateFile(roseContent, REQUIRED_ROSE_COLUMNS, 'Rose');
      if (svincolatiContent) {
        validateFile(svincolatiContent, REQUIRED_CALCIATORI_COLUMNS, 'Svincolati');
      }
      
      updateLeagueAll(selectedLeagueId, calciatoriContent, roseContent, svincolatiContent);
      
      setModalType('none');
      onLeagueUpdated();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Errore aggiornamento');
    } finally {
      setIsLoading(false);
    }
  }, [selectedLeagueId, onLeagueUpdated]);
  
  // Eliminazione campionato
  const handleDeleteLeague = useCallback(() => {
    if (!selectedLeagueId) return;
    
    deleteLeague(selectedLeagueId);
    setModalType('none');
    onLeagueDeleted(selectedLeagueId);
  }, [selectedLeagueId, onLeagueDeleted]);
  
  // Carica demo
  const handleLoadDemo = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    
    try {
      const leagueId = await createDemoLeague();
      onLeagueCreated(leagueId);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Errore caricamento demo');
    } finally {
      setIsLoading(false);
    }
  }, [onLeagueCreated]);
  
  // Reset form quando cambia modal
  const openModal = (type: ModalType) => {
    setError(null);
    setNewLeagueName('');
    setModalType(type);
  };
  
  const selectedLeague = leagues.find(l => l.id === selectedLeagueId);
  
  return (
    <div className="league-manager">
      <div className="league-selector">
        <label>🏆 Campionato:</label>
        <select 
          value={selectedLeagueId || ''} 
          onChange={e => onLeagueChange(e.target.value || null)}
          title="Seleziona campionato"
        >
          <option value="">-- Seleziona --</option>
          {leagues.map(league => (
            <option key={league.id} value={league.id}>
              {league.name}
            </option>
          ))}
        </select>
        
        <div className="league-actions">
          <button 
            className="btn btn-primary"
            onClick={() => openModal('create')}
            title="Aggiungi nuovo campionato"
          >
            ➕ Aggiungi
          </button>
          
          {leagues.length === 0 && (
            <button 
              className="btn btn-secondary"
              onClick={handleLoadDemo}
              disabled={isLoading}
              title="Carica dati demo"
            >
              {isLoading ? '⏳ Caricamento...' : '📥 Carica Demo'}
            </button>
          )}
          
          {selectedLeagueId && (
            <>
              <button 
                className="btn btn-secondary"
                onClick={() => openModal('updateSvincolati')}
                title="Aggiorna lista svincolati"
              >
                🔄 Aggiorna Svincolati
              </button>
              <button 
                className="btn btn-outline"
                onClick={() => openModal('updateAll')}
                title="Aggiorna tutti i dati"
              >
                📤 Aggiorna Tutto
              </button>
              <button 
                className="btn btn-danger"
                onClick={() => openModal('delete')}
                title="Elimina campionato"
              >
                🗑️
              </button>
            </>
          )}
        </div>
      </div>
      
      {selectedLeague && (
        <div className="league-info">
          <span className="league-meta">
            Creato: {new Date(selectedLeague.createdAt).toLocaleDateString('it-IT')}
            {selectedLeague.updatedAt > selectedLeague.createdAt && (
              <> • Aggiornato: {new Date(selectedLeague.updatedAt).toLocaleDateString('it-IT')}</>
            )}
          </span>
        </div>
      )}
      
      {/* Modal Creazione */}
      {modalType === 'create' && (
        <div className="modal-overlay" onClick={() => setModalType('none')}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h3>➕ Nuovo Campionato</h3>
            
            <div className="form-group">
              <label>Nome campionato:</label>
              <input 
                type="text"
                value={newLeagueName}
                onChange={e => setNewLeagueName(e.target.value)}
                placeholder="es. Serie A 25/26 - Lega Tony"
                autoFocus
              />
            </div>
            
            <div className="form-group">
              <label>📄 lista_calciatori.toon *</label>
              <input 
                type="file" 
                ref={calciatoriRef}
                accept=".toon,.txt"
              />
            </div>
            
            <div className="form-group">
              <label>📄 rose.toon *</label>
              <input 
                type="file" 
                ref={roseRef}
                accept=".toon,.txt"
              />
            </div>
            
            <div className="form-group">
              <label>📄 lista_svincolati.toon (opzionale)</label>
              <input 
                type="file" 
                ref={svincolatiRef}
                accept=".toon,.txt"
              />
              <small>Se omesso, verranno usati i giocatori senza owner dalla lista calciatori</small>
            </div>
            
            {error && <div className="error-message">⚠️ {error}</div>}
            
            <div className="modal-actions">
              <button 
                className="btn btn-secondary"
                onClick={() => setModalType('none')}
              >
                Annulla
              </button>
              <button 
                className="btn btn-primary"
                onClick={handleCreateLeague}
                disabled={isLoading}
              >
                {isLoading ? '⏳ Creazione...' : '✅ Crea Campionato'}
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* Modal Aggiorna Svincolati */}
      {modalType === 'updateSvincolati' && (
        <div className="modal-overlay" onClick={() => setModalType('none')}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h3>🔄 Aggiorna Svincolati</h3>
            <p>Campionato: <strong>{selectedLeague?.name}</strong></p>
            
            <div className="form-group">
              <label>📄 lista_svincolati.toon</label>
              <input 
                type="file" 
                ref={svincolatiUpdateRef}
                accept=".toon,.txt"
              />
            </div>
            
            <div className="info-box">
              ℹ️ I giocatori precedentemente rimossi rimarranno nascosti se presenti nella nuova lista.
            </div>
            
            {error && <div className="error-message">⚠️ {error}</div>}
            
            <div className="modal-actions">
              <button 
                className="btn btn-secondary"
                onClick={() => setModalType('none')}
              >
                Annulla
              </button>
              <button 
                className="btn btn-primary"
                onClick={handleUpdateSvincolati}
                disabled={isLoading}
              >
                {isLoading ? '⏳ Aggiornamento...' : '✅ Aggiorna'}
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* Modal Aggiorna Tutto */}
      {modalType === 'updateAll' && (
        <div className="modal-overlay" onClick={() => setModalType('none')}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h3>📤 Aggiorna Tutto</h3>
            <p>Campionato: <strong>{selectedLeague?.name}</strong></p>
            
            <div className="form-group">
              <label>📄 lista_calciatori.toon *</label>
              <input 
                type="file" 
                ref={calciatoriRef}
                accept=".toon,.txt"
              />
            </div>
            
            <div className="form-group">
              <label>📄 rose.toon *</label>
              <input 
                type="file" 
                ref={roseRef}
                accept=".toon,.txt"
              />
            </div>
            
            <div className="form-group">
              <label>📄 lista_svincolati.toon (opzionale)</label>
              <input 
                type="file" 
                ref={svincolatiRef}
                accept=".toon,.txt"
              />
            </div>
            
            {error && <div className="error-message">⚠️ {error}</div>}
            
            <div className="modal-actions">
              <button 
                className="btn btn-secondary"
                onClick={() => setModalType('none')}
              >
                Annulla
              </button>
              <button 
                className="btn btn-primary"
                onClick={handleUpdateAll}
                disabled={isLoading}
              >
                {isLoading ? '⏳ Aggiornamento...' : '✅ Aggiorna Tutto'}
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* Modal Conferma Eliminazione */}
      {modalType === 'delete' && (
        <div className="modal-overlay" onClick={() => setModalType('none')}>
          <div className="modal modal-danger" onClick={e => e.stopPropagation()}>
            <h3>🗑️ Elimina Campionato</h3>
            <p>Sei sicuro di voler eliminare <strong>{selectedLeague?.name}</strong>?</p>
            <p className="warning-text">Questa azione non può essere annullata.</p>
            
            <div className="modal-actions">
              <button 
                className="btn btn-secondary"
                onClick={() => setModalType('none')}
              >
                Annulla
              </button>
              <button 
                className="btn btn-danger"
                onClick={handleDeleteLeague}
              >
                🗑️ Elimina
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
