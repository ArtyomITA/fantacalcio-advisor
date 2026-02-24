import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { Player, ScoredPlayer, AppSettings, DEFAULT_SETTINGS, Recommendation, AlgorithmType, ALGORITHM_DESCRIPTIONS, League, LeagueId, LeagueData } from './lib/types';
import { parseCalciatori, getSvincolati, getTeamPlayers, getUniqueOwners as getUniqueOwnersFromToon } from './lib/toon';
import { scoreAllPlayers, sortByScore, filterByRuolo, filterBySquadra, filterByPGv, excludeFuoriLista, getUniqueSquadre, getUniqueOwners, filterBySearch, sortByProperty } from './lib/scoring';
import { findCandidatesToRelease, generateRecommendations, buildTop54Shortlist, exportRecommendationsToCSV, exportShortlistToCSV, calculateTeamStats, getRecommendations } from './lib/reco';
import { 
  listLeagues, 
  getLeagueData, 
  getActiveLeagueId, 
  setActiveLeagueId,
  getAvailableFreeAgents,
  getRemovedFreeAgents,
  removeFreeAgent,
  restoreFreeAgent,
  isPlayerRemoved,
  makePlayerKey,
  createDemoLeague
} from './lib/leagueStore';
import { Controls } from './components/Controls';
import { Table, getPlayerColumns, getSvincolatiColumns } from './components/Table';
import { Filters } from './components/Filters';
import { Recommendations } from './components/Recommendations';
import { Shortlist } from './components/Shortlist';
import { TeamStats } from './components/TeamStats';
import { LeagueManager } from './components/LeagueManager';
import './App.css';

function App() {
  // ========================================
  // LEAGUE STATE
  // ========================================
  const [leagues, setLeagues] = useState<League[]>([]);
  const [selectedLeagueId, setSelectedLeagueId] = useState<LeagueId | null>(null);
  const [leagueData, setLeagueData] = useState<LeagueData | null>(null);
  const [leagueVersion, setLeagueVersion] = useState(0); // Per forzare refresh

  // State per i dati (derivati da leagueData)
  const [calciatori, setCalciatori] = useState<Player[]>([]);
  const [svincolatiRaw, setSvincolatiRaw] = useState<Player[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Toggle mostra giocatori rimossi
  const [showRemovedPlayers, setShowRemovedPlayers] = useState(false);

  // State per le impostazioni
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  // State per il selettore squadra analizzata
  const [selectedTeam, setSelectedTeam] = useState<string>('');

  // State per la ricerca
  const [rosaSearch, setRosaSearch] = useState('');
  const [svincolatiSearch, setSvincolatiSearch] = useState('');

  // State per i filtri rosa
  const [rosaRuoloFilter, setRosaRuoloFilter] = useState('all');
  const [rosaSquadraFilter, setRosaSquadraFilter] = useState('all');
  const [rosaSortKey, setRosaSortKey] = useState('finalScore');
  const [rosaSortDir, setRosaSortDir] = useState<'asc' | 'desc'>('desc');

  // State per i filtri svincolati
  const [svincolatiRuoloFilter, setSvincolatiRuoloFilter] = useState('all');
  const [svincolatiSquadraFilter, setSvincolatiSquadraFilter] = useState('all');
  const [svincolatiMinPGv, setSvincolatiMinPGv] = useState(0);
  const [svincolatiExcludeFuori, setSvincolatiExcludeFuori] = useState(true);
  const [svincolatiSortKey, setSvincolatiSortKey] = useState('finalScore');
  const [svincolatiSortDir, setSvincolatiSortDir] = useState<'asc' | 'desc'>('desc');

  // Tab attiva
  const [activeTab, setActiveTab] = useState<'main' | 'shortlist'>('main');

  // Algoritmo selezionato
  const [selectedAlgorithm, setSelectedAlgorithm] = useState<AlgorithmType>(AlgorithmType.NO_ALGO);
  
  // Stato per raccomandazioni async
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [isLoadingRecommendations, setIsLoadingRecommendations] = useState(false);

  // ========================================
  // LEAGUE MANAGEMENT
  // ========================================
  
  // Carica leagues all'avvio, oppure crea demo se vuoto
  useEffect(() => {
    const initLeagues = async () => {
      let storedLeagues = listLeagues();
      
      // Se non ci sono campionati, carica il demo automaticamente
      if (storedLeagues.length === 0) {
        console.log('[App] Nessun campionato trovato, carico demo...');
        try {
          const demoId = await createDemoLeague();
          storedLeagues = listLeagues();
          setLeagues(storedLeagues);
          setSelectedLeagueId(demoId);
          console.log('[App] Demo caricato con successo:', demoId);
          return;
        } catch (e) {
          console.error('[App] Errore caricamento demo:', e);
          setLoadError('Errore caricamento demo. Carica i file manualmente.');
        }
      }
      
      setLeagues(storedLeagues);
      
      const activeId = getActiveLeagueId();
      if (activeId && storedLeagues.some(l => l.id === activeId)) {
        setSelectedLeagueId(activeId);
      } else if (storedLeagues.length > 0) {
        setSelectedLeagueId(storedLeagues[0].id);
      }
    };
    
    initLeagues();
  }, []);

  // Carica dati quando cambia campionato
  useEffect(() => {
    if (!selectedLeagueId) {
      setLeagueData(null);
      setCalciatori([]);
      setSvincolatiRaw([]);
      setIsLoaded(false);
      return;
    }

    const data = getLeagueData(selectedLeagueId);
    if (data) {
      setLeagueData(data);
      setCalciatori(data.merged.length > 0 ? data.merged : data.calciatori);
      // Usa svincolati disponibili (filtrati dai rimossi)
      setSvincolatiRaw(getAvailableFreeAgents(selectedLeagueId));
      
      // Imposta prima squadra se non selezionata
      const owners = getUniqueOwners(data.merged.length > 0 ? data.merged : data.calciatori);
      if (owners.length > 0 && !selectedTeam) {
        setSelectedTeam(owners[0]);
      }
      
      setIsLoaded(true);
      setActiveLeagueId(selectedLeagueId);
    }
  }, [selectedLeagueId, leagueVersion]);

  // Handler creazione campionato
  const handleLeagueCreated = useCallback((leagueId: LeagueId) => {
    setLeagues(listLeagues());
    setSelectedLeagueId(leagueId);
    setLeagueVersion(v => v + 1);
  }, []);

  // Handler aggiornamento campionato
  const handleLeagueUpdated = useCallback(() => {
    setLeagueVersion(v => v + 1);
  }, []);

  // Handler eliminazione campionato
  const handleLeagueDeleted = useCallback((deletedId: LeagueId) => {
    const newLeagues = listLeagues();
    setLeagues(newLeagues);
    
    if (selectedLeagueId === deletedId) {
      setSelectedLeagueId(newLeagues.length > 0 ? newLeagues[0].id : null);
    }
    setLeagueVersion(v => v + 1);
  }, [selectedLeagueId]);

  // Handler cambio campionato
  const handleLeagueChange = useCallback((leagueId: LeagueId | null) => {
    setSelectedLeagueId(leagueId);
    setSelectedTeam(''); // Reset team selection
  }, []);

  // ========================================
  // FREE AGENTS MANAGEMENT
  // ========================================
  
  // Handler rimozione svincolato
  const handleRemoveFreeAgent = useCallback((player: Player) => {
    if (!selectedLeagueId) return;
    removeFreeAgent(selectedLeagueId, player);
    setLeagueVersion(v => v + 1);
  }, [selectedLeagueId]);

  // Handler ripristino svincolato
  const handleRestoreFreeAgent = useCallback((player: Player) => {
    if (!selectedLeagueId) return;
    restoreFreeAgent(selectedLeagueId, player);
    setLeagueVersion(v => v + 1);
  }, [selectedLeagueId]);

  // Controlla se un giocatore è rimosso
  const checkIsPlayerRemoved = useCallback((player: Player): boolean => {
    if (!selectedLeagueId) return false;
    return isPlayerRemoved(selectedLeagueId, player);
  }, [selectedLeagueId]);

  // Svincolati per visualizzazione (tutti o solo disponibili)
  const svincolatiForDisplay = useMemo(() => {
    if (!selectedLeagueId || !leagueData) return [];
    
    if (showRemovedPlayers) {
      // Mostra tutti (disponibili + rimossi)
      return leagueData.svincolati;
    }
    return getAvailableFreeAgents(selectedLeagueId);
  }, [selectedLeagueId, leagueData, showRemovedPlayers, leagueVersion]);

  // Conta rimossi
  const removedCount = useMemo(() => {
    if (!selectedLeagueId) return 0;
    return getRemovedFreeAgents(selectedLeagueId).length;
  }, [selectedLeagueId, leagueVersion]);

  // Carica dati demo (legacy - ora usa LeagueManager)
  const loadDemo = useCallback(async () => {
    // Questa funzione è mantenuta per compatibilità ma ora
    // il caricamento avviene tramite LeagueManager
    setLoadError('Usa "Aggiungi Campionato" o "Carica Demo" dal pannello campionati');
  }, []);

  // Lista delle squadre disponibili
  const availableTeams = useMemo(() => {
    return getUniqueOwners(calciatori);
  }, [calciatori]);

  // Dati processati
  const teamPlayers = useMemo(() => {
    if (!selectedTeam) return [];
    return getTeamPlayers(calciatori, selectedTeam);
  }, [calciatori, selectedTeam]);

  const scoredTeam = useMemo(() => {
    return scoreAllPlayers(teamPlayers, settings.weights);
  }, [teamPlayers, settings.weights]);

  const scoredSvincolati = useMemo(() => {
    return scoreAllPlayers(svincolatiForDisplay, settings.weights);
  }, [svincolatiForDisplay, settings.weights]);

  // Rosa filtrata e ordinata
  const filteredTeam = useMemo(() => {
    let result = scoredTeam;
    // Filtro ricerca
    result = filterBySearch(result, rosaSearch);
    if (rosaRuoloFilter !== 'all') {
      result = filterByRuolo(result, rosaRuoloFilter as 'P' | 'D' | 'C' | 'A');
    }
    if (rosaSquadraFilter !== 'all') {
      result = filterBySquadra(result, rosaSquadraFilter);
    }
    return sortByProperty(result, rosaSortKey as keyof ScoredPlayer, rosaSortDir === 'asc');
  }, [scoredTeam, rosaSearch, rosaRuoloFilter, rosaSquadraFilter, rosaSortKey, rosaSortDir]);

  // Svincolati filtrati e ordinati
  const filteredSvincolati = useMemo(() => {
    let result = scoredSvincolati;
    // Filtro ricerca
    result = filterBySearch(result, svincolatiSearch);
    if (svincolatiRuoloFilter !== 'all') {
      result = filterByRuolo(result, svincolatiRuoloFilter as 'P' | 'D' | 'C' | 'A');
    }
    if (svincolatiSquadraFilter !== 'all') {
      result = filterBySquadra(result, svincolatiSquadraFilter);
    }
    if (svincolatiMinPGv > 0) {
      result = filterByPGv(result, svincolatiMinPGv);
    }
    if (svincolatiExcludeFuori) {
      result = excludeFuoriLista(result);
    }
    return sortByProperty(result, svincolatiSortKey as keyof ScoredPlayer, svincolatiSortDir === 'asc');
  }, [scoredSvincolati, svincolatiSearch, svincolatiRuoloFilter, svincolatiSquadraFilter, svincolatiMinPGv, svincolatiExcludeFuori, svincolatiSortKey, svincolatiSortDir]);

  // Squadre uniche per i filtri
  const teamSquadre = useMemo(() => getUniqueSquadre(teamPlayers), [teamPlayers]);
  const svincolatiSquadre = useMemo(() => getUniqueSquadre(svincolatiForDisplay), [svincolatiForDisplay]);

  // Raccomandazioni (async per supportare algoritmi ML/Sim)
  useEffect(() => {
    if (!isLoaded || !scoredTeam.length) {
      setRecommendations([]);
      return;
    }

    let cancelled = false;
    
    const loadRecommendations = async () => {
      setIsLoadingRecommendations(true);
      try {
        const recs = await getRecommendations(
          teamPlayers,
          svincolatiRaw,
          selectedAlgorithm,
          {
            maxPerRole: settings.maxSvincoliPerRuolo,
            keepGoalkeeperPackage: settings.keepGoalkeeperPackage,
            weights: settings.weights,
          }
        );
        if (!cancelled) {
          setRecommendations(recs);
        }
      } catch (error) {
        console.error('Errore generazione raccomandazioni:', error);
        if (!cancelled) {
          setRecommendations([]);
        }
      } finally {
        if (!cancelled) {
          setIsLoadingRecommendations(false);
        }
      }
    };

    loadRecommendations();
    
    return () => { cancelled = true; };
  }, [scoredTeam, svincolatiRaw, teamPlayers, settings, isLoaded, selectedAlgorithm]);

  // Top 54 Shortlist
  const shortlist54 = useMemo(() => {
    if (!isLoaded) return [];
    return buildTop54Shortlist(svincolatiRaw, settings.weights);
  }, [svincolatiRaw, settings.weights, isLoaded]);

  // Statistiche squadra
  const teamStats = useMemo(() => {
    return calculateTeamStats(scoredTeam);
  }, [scoredTeam]);

  // Handler sort rosa
  const handleRosaSort = (key: string) => {
    if (rosaSortKey === key) {
      setRosaSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setRosaSortKey(key);
      setRosaSortDir('desc');
    }
  };

  // Handler sort svincolati
  const handleSvincolatiSort = (key: string) => {
    if (svincolatiSortKey === key) {
      setSvincolatiSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSvincolatiSortKey(key);
      setSvincolatiSortDir('desc');
    }
  };

  // Export CSV
  const handleExportRecommendations = () => {
    const csv = exportRecommendationsToCSV(recommendations);
    downloadCSV(csv, 'raccomandazioni.csv');
  };

  const handleExportShortlist = () => {
    const csv = exportShortlistToCSV(shortlist54);
    downloadCSV(csv, 'shortlist54.csv');
  };

  const downloadCSV = (content: string, filename: string) => {
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="app">
      <header className="app-header">
        <h1>⚽ Fantacalcio Advisor</h1>
        {selectedTeam && <p>Analisi rosa e consigli di riparazione per <strong>{selectedTeam}</strong></p>}
      </header>

      {/* League Manager - sempre visibile */}
      <LeagueManager
        leagues={leagues}
        selectedLeagueId={selectedLeagueId}
        onLeagueChange={handleLeagueChange}
        onLeagueCreated={handleLeagueCreated}
        onLeagueUpdated={handleLeagueUpdated}
        onLeagueDeleted={handleLeagueDeleted}
      />

      {isLoaded && (
        <>
          <Controls
            settings={settings}
            onSettingsChange={setSettings}
            onLoadDemo={loadDemo}
            onExportRecommendations={handleExportRecommendations}
            onExportShortlist={handleExportShortlist}
            isDataLoaded={isLoaded}
            selectedTeam={selectedTeam}
            availableTeams={availableTeams}
            onTeamChange={setSelectedTeam}
            selectedAlgorithm={selectedAlgorithm}
            onAlgorithmChange={setSelectedAlgorithm}
            isLoadingRecommendations={isLoadingRecommendations}
          />

          <div className="tabs">
            <button
              className={`tab ${activeTab === 'main' ? 'active' : ''}`}
              onClick={() => setActiveTab('main')}
            >
              📊 Rosa & Svincolati
            </button>
            <button
              className={`tab ${activeTab === 'shortlist' ? 'active' : ''}`}
              onClick={() => setActiveTab('shortlist')}
            >
              📋 Shortlist 54
            </button>
          </div>

          {activeTab === 'main' && (
            <>
              <TeamStats
                totalCost={teamStats.totalCost}
                avgScore={teamStats.avgScore}
                byRole={teamStats.byRole}
                fuoriListaCount={teamStats.fuoriListaCount}
                crediti={settings.crediti}
              />

              <div className="main-layout">
                <div className="panel">
                  <h2>🏠 Rosa {selectedTeam}</h2>
                  <Filters
                    ruoloFilter={rosaRuoloFilter}
                    squadraFilter={rosaSquadraFilter}
                    onRuoloChange={setRosaRuoloFilter}
                    onSquadraChange={setRosaSquadraFilter}
                    squadre={teamSquadre}
                    searchText={rosaSearch}
                    onSearchChange={setRosaSearch}
                  />
                  <Table
                    data={filteredTeam}
                    columns={getPlayerColumns(false)}
                    sortKey={rosaSortKey}
                    sortDirection={rosaSortDir}
                    onSort={handleRosaSort}
                    rowClassName={(row) => row.fuoriLista ? 'fuori-lista-row' : ''}
                  />
                </div>

                <div className="panel">
                  <h2>🔓 Svincolati</h2>
                  
                  {/* Toggle mostra rimossi */}
                  <div className="show-removed-toggle">
                    <label>
                      <input
                        type="checkbox"
                        checked={showRemovedPlayers}
                        onChange={e => setShowRemovedPlayers(e.target.checked)}
                      />
                      👁️ Mostra rimossi
                    </label>
                    {removedCount > 0 && (
                      <span className="removed-count">{removedCount} rimossi</span>
                    )}
                  </div>
                  
                  <Filters
                    ruoloFilter={svincolatiRuoloFilter}
                    squadraFilter={svincolatiSquadraFilter}
                    onRuoloChange={setSvincolatiRuoloFilter}
                    onSquadraChange={setSvincolatiSquadraFilter}
                    squadre={svincolatiSquadre}
                    showPGvFilter
                    minPGv={svincolatiMinPGv}
                    onMinPGvChange={setSvincolatiMinPGv}
                    showFuoriListaFilter
                    excludeFuoriLista={svincolatiExcludeFuori}
                    onExcludeFuoriListaChange={setSvincolatiExcludeFuori}
                    searchText={svincolatiSearch}
                    onSearchChange={setSvincolatiSearch}
                  />
                  <Table
                    data={filteredSvincolati}
                    columns={getSvincolatiColumns(selectedLeagueId ? {
                      onRemove: handleRemoveFreeAgent,
                      onRestore: handleRestoreFreeAgent,
                      isRemoved: checkIsPlayerRemoved,
                      showRemoved: showRemovedPlayers,
                    } : undefined)}
                    sortKey={svincolatiSortKey}
                    sortDirection={svincolatiSortDir}
                    onSort={handleSvincolatiSort}
                    rowClassName={(row) => {
                      const classes: string[] = [];
                      if ((row as ScoredPlayer).fuoriLista) classes.push('fuori-lista-row');
                      if (checkIsPlayerRemoved(row as Player)) classes.push('removed-row');
                      return classes.join(' ');
                    }}
                  />
                </div>
              </div>

              <Recommendations 
                recommendations={recommendations} 
                algorithmType={selectedAlgorithm}
                isLoading={isLoadingRecommendations}
                teamPlayers={teamPlayers}
                svincolati={svincolatiRaw}
                teamName={selectedTeam}
              />
            </>
          )}

          {activeTab === 'shortlist' && (
            <Shortlist players={shortlist54} />
          )}
        </>
      )}

      {!isLoaded && (
        <div className="welcome-message">
          <h2>👋 Benvenuto!</h2>
          {leagues.length === 0 ? (
            <>
              <p>Per iniziare, crea un nuovo campionato o carica i dati demo:</p>
              <ol>
                <li>Clicca <strong>"➕ Aggiungi"</strong> per creare un nuovo campionato con i tuoi file TOON</li>
                <li>Oppure clicca <strong>"📥 Carica Demo"</strong> per provare con dati di esempio</li>
              </ol>
            </>
          ) : (
            <p>Seleziona un campionato dal menu a tendina sopra per iniziare l'analisi.</p>
          )}
          {loadError && (
            <div className="error-message">
              <strong>⚠️ Errore:</strong> {loadError}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default App;
