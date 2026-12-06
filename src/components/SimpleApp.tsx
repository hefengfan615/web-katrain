import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GoBoard } from './GoBoard';
import { PwaInstallBanner } from './PwaInstallBanner';
import { useGameStore } from '../store/gameStore';
import { getPlayerUndoSteps } from '../utils/playerUndo';
import { readAutoSavedGame, writeAutoSavedGame } from '../utils/autoSave';
import { generateSgfFromTree, parseSgf } from '../utils/sgf';
import { readLocalStorage, writeLocalStorage } from '../utils/storage';
import type { BoardSize, GameRules, KataGoBackendPreference, Player } from '../types';

type PlayMode = 'pvp' | 'pva' | 'aiai';

const SIMPLE_PREFS_KEY = 'web-katrain:simple_prefs:v1';

const readSimplePrefs = (): { playMode: PlayMode; humanColor: Player } => {
  const fallback = { playMode: 'pva' as PlayMode, humanColor: 'black' as Player };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = readLocalStorage(SIMPLE_PREFS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<{ playMode: PlayMode; humanColor: Player }> | null;
    const playMode = parsed?.playMode;
    const humanColor = parsed?.humanColor;
    return {
      playMode: playMode === 'pvp' || playMode === 'pva' || playMode === 'aiai' ? playMode : fallback.playMode,
      humanColor: humanColor === 'black' || humanColor === 'white' ? humanColor : fallback.humanColor,
    };
  } catch {
    return fallback;
  }
};

const BOARD_SIZES: BoardSize[] = [9, 13, 19];
const RULES: Array<{ value: GameRules; label: string }> = [
  { value: 'japanese', label: '日本规则' },
  { value: 'chinese', label: '中国规则' },
  { value: 'korean', label: '韩国规则' },
  { value: 'aga', label: 'AGA 规则' },
  { value: 'new-zealand', label: '新西兰规则' },
];
const BACKENDS: Array<{ value: KataGoBackendPreference; label: string }> = [
  { value: 'webgpu', label: 'WebGPU（推荐）' },
  { value: 'wasm', label: 'WASM（兼容）' },
];

const playerName = (player: Player): string => (player === 'black' ? '黑' : '白');
const other = (player: Player): Player => (player === 'black' ? 'white' : 'black');

const formatScoreLead = (lead: number): string => {
  if (Math.abs(lead) < 0.05) return '均势';
  const side = lead > 0 ? '黑' : '白';
  return `${side}领先 ${Math.abs(lead).toFixed(1)} 目`;
};

const engineLabel = (status: string): string => {
  if (status === 'loading') return '引擎加载中…';
  if (status === 'ready') return '引擎就绪';
  if (status === 'error') return '引擎出错';
  return '引擎待机';
};

export const SimpleApp: React.FC = () => {
  const currentPlayer = useGameStore((state) => state.currentPlayer);
  const moveHistory = useGameStore((state) => state.moveHistory);
  const komi = useGameStore((state) => state.komi);
  const capturedBlack = useGameStore((state) => state.capturedBlack);
  const capturedWhite = useGameStore((state) => state.capturedWhite);
  const settings = useGameStore((state) => state.settings);
  const isAnalysisMode = useGameStore((state) => state.isAnalysisMode);
  const analysisData = useGameStore((state) => state.analysisData);
  const engineStatus = useGameStore((state) => state.engineStatus);
  const engineBackend = useGameStore((state) => state.engineBackend);
  const isAiThinking = useGameStore((state) => state.isAiThinking);
  const aiColor = useGameStore((state) => state.aiColor);
  const isAiPlaying = useGameStore((state) => state.isAiPlaying);
  const notification = useGameStore((state) => state.notification);
  const endState = useGameStore((state) => state.currentNode.endState);

  const startNewGame = useGameStore((state) => state.startNewGame);
  const passTurn = useGameStore((state) => state.passTurn);
  const undoMove = useGameStore((state) => state.undoMove);
  const scheduleAiMove = useGameStore((state) => state.scheduleAiMove);
  const cancelAiMove = useGameStore((state) => state.cancelAiMove);
  const toggleAnalysisMode = useGameStore((state) => state.toggleAnalysisMode);
  const runAnalysis = useGameStore((state) => state.runAnalysis);
  const updateSettings = useGameStore((state) => state.updateSettings);
  const clearNotification = useGameStore((state) => state.clearNotification);
  const loadGame = useGameStore((state) => state.loadGame);
  const navigateEnd = useGameStore((state) => state.navigateEnd);

  const [playMode, setPlayMode] = useState<PlayMode>(() => readSimplePrefs().playMode);
  const [humanColor, setHumanColor] = useState<Player>(() => readSimplePrefs().humanColor);
  const [pausedAi, setPausedAi] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pageHidden, setPageHidden] = useState(
    () => typeof document !== 'undefined' && document.visibilityState === 'hidden',
  );
  const [scoreText, setScoreText] = useState<string | null>(null);
  const [scoreBusy, setScoreBusy] = useState(false);
  const [showTerritory, setShowTerritory] = useState(false);
  const scoredAtMoveCountRef = useRef<number | null>(null);
  const [boardSize, setBoardSize] = useState<BoardSize>(settings.defaultBoardSize);
  const [handicap, setHandicap] = useState(settings.defaultHandicap);
  const [rules, setRules] = useState<GameRules>(settings.gameRules);
  const [draftKomi, setDraftKomi] = useState(komi);
  const [thinkSecondsDraft, setThinkSecondsDraft] = useState(String(Math.round(settings.katagoMaxTimeMs / 1000)));
  const [boardPx, setBoardPx] = useState(560);
  const boardAreaRef = useRef<HTMLDivElement | null>(null);
  const restoredRef = useRef(false);

  // Bring back the position from the last visit. The auto-save is the same
  // store the old shell used, so nothing is lost by dropping that shell.
  useEffect(() => {
    if (restoredRef.current) return;
    restoredRef.current = true;
    const snapshot = readAutoSavedGame();
    if (!snapshot) return;
    try {
      loadGame(parseSgf(snapshot.sgf));
      navigateEnd();
    } catch {
      // A damaged snapshot should not stop the app from starting.
    }
  }, [loadGame, navigateEnd]);

  // Persist after every move and once more when the page is hidden, so a
  // reload or a closed tab returns to this exact position.
  useEffect(() => {
    const write = () => {
      try {
        writeAutoSavedGame(generateSgfFromTree(useGameStore.getState().rootNode));
      } catch {
        // Storage can be full or unavailable; playing on still works.
      }
    };
    const timeout = window.setTimeout(write, 600);
    const writeOnHide = () => {
      if (document.visibilityState === 'hidden') write();
    };
    window.addEventListener('pagehide', write);
    document.addEventListener('visibilitychange', writeOnHide);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener('pagehide', write);
      document.removeEventListener('visibilitychange', writeOnHide);
    };
  }, [moveHistory.length]);

  // Keep the board perfectly square and scaled to whichever axis is smaller,
  // so intersections, stones and the placement marker stay aligned.
  useEffect(() => {
    const area = boardAreaRef.current;
    if (!area) return;
    const update = () => {
      const rect = area.getBoundingClientRect();
      const next = Math.floor(Math.max(0, Math.min(rect.width, rect.height)));
      if (next > 0) setBoardPx(next);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(area);
    window.addEventListener('resize', update);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
    };
  }, []);

  // The simplified UI plays at full strength ("9 dan"); rank-style weakening
  // and the old anime board from the earlier build must not linger in stored
  // settings.
  useEffect(() => {
    if (settings.aiStrategy !== 'default') updateSettings({ aiStrategy: 'default' });
    // Stones and the placement marker must sit exactly on the intersection;
    // the optional fuzzy jitter would move every stone off-centre.
    if (settings.fuzzyStonePlacement) updateSettings({ fuzzyStonePlacement: false });
    if (settings.boardTheme !== 'cosumi') updateSettings({ boardTheme: 'cosumi' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the chosen mode across reloads as well, otherwise a restored game
  // could immediately continue with an AI move the player did not ask for.
  useEffect(() => {
    writeLocalStorage(SIMPLE_PREFS_KEY, JSON.stringify({ playMode, humanColor }));
  }, [playMode, humanColor]);

  // Keep the document theme and language in sync without the old shell.
  useEffect(() => {
    document.documentElement.lang = 'zh-Hans';
    document.documentElement.dataset.uiTheme = settings.uiTheme;
  }, [settings.uiTheme]);

  // A hidden tab or an open settings dialog is not a game position the AI
  // should be spending the engine on.
  useEffect(() => {
    const update = () => setPageHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);

  const aiSuspended = settingsOpen || pageHidden;

  const setAiSide = useCallback((mode: PlayMode, color: Player) => {
    if (mode === 'pvp') {
      useGameStore.setState({ isAiPlaying: false, aiColor: null });
      return;
    }
    if (mode === 'pva') {
      useGameStore.setState({ isAiPlaying: true, aiColor: other(color) });
      return;
    }
    useGameStore.setState({ isAiPlaying: true, aiColor: useGameStore.getState().currentPlayer });
  }, []);

  // AI games: make sure the engine owns the correct side after any mode change.
  useEffect(() => {
    setAiSide(playMode, humanColor);
    setPausedAi(false);
  }, [playMode, humanColor, setAiSide]);

  // Pause the engine while the settings dialog is open or the tab is hidden,
  // and pick the game back up when the player returns.
  useEffect(() => {
    if (playMode === 'pvp') return;
    if (aiSuspended) {
      cancelAiMove();
      useGameStore.setState({ isAiPlaying: false, isAiThinking: false });
      return;
    }
    if (pausedAi) return;
    useGameStore.setState({
      isAiPlaying: true,
      aiColor: playMode === 'pva' ? other(humanColor) : useGameStore.getState().currentPlayer,
    });
  }, [aiSuspended, playMode, humanColor, pausedAi, cancelAiMove]);

  // Drive AI moves. AI-vs-AI alternates the engine color on every turn.
  useEffect(() => {
    if (playMode === 'pvp' || pausedAi || aiSuspended) return;
    if (endState) return;
    if (playMode === 'pva') {
      if (!isAiPlaying || currentPlayer !== aiColor) return;
    } else {
      if (isAiThinking) return;
      useGameStore.setState({ isAiPlaying: true, aiColor: currentPlayer });
    }
    if (!isAiThinking) scheduleAiMove(260);
  }, [playMode, pausedAi, aiSuspended, endState, currentPlayer, aiColor, isAiPlaying, isAiThinking, scheduleAiMove]);

  const handleNewGame = useCallback(() => {
    startNewGame({ komi: draftKomi, rules, boardSize, handicap });
    setScoreText(null);
    setShowTerritory(false);
    const nextPlayer = useGameStore.getState().currentPlayer;
    if (playMode === 'pvp') {
      useGameStore.setState({ isAiPlaying: false, aiColor: null });
    } else if (playMode === 'pva') {
      useGameStore.setState({ isAiPlaying: true, aiColor: other(humanColor) });
    } else {
      useGameStore.setState({ isAiPlaying: true, aiColor: nextPlayer });
    }
    setPausedAi(false);
  }, [startNewGame, draftKomi, rules, boardSize, handicap, playMode, humanColor]);

  const handleUndo = useCallback(() => {
    const state = useGameStore.getState();
    if (playMode === 'aiai') setPausedAi(true);
    const steps = getPlayerUndoSteps(state);
    for (let i = 0; i < steps; i += 1) undoMove();
    setScoreText(null);
  }, [playMode, undoMove]);

  const handleScore = useCallback(async () => {
    setScoreBusy(true);
    try {
      // Counting a position must not race an AI move: pause the engine and let
      // any reply that is already in flight land before reading the board.
      if (playMode !== 'pvp') {
        setPausedAi(true);
        useGameStore.setState({ isAiPlaying: false });
        for (let i = 0; i < 60 && useGameStore.getState().isAiThinking; i += 1) {
          await new Promise((resolve) => window.setTimeout(resolve, 100));
        }
      }
      if (!useGameStore.getState().settings.analysisShowOwnership) {
        updateSettings({ analysisShowOwnership: true });
      }
      if (!useGameStore.getState().isAnalysisMode) toggleAnalysisMode();
      const visits = Math.max(50, Math.min(useGameStore.getState().settings.katagoVisits, 2000));
      await runAnalysis({ force: true, visits });
      const result = useGameStore.getState().analysisData;
      if (!result) {
        setScoreText('暂时无法估算目数');
        return;
      }
      const win = (result.rootWinRate * 100).toFixed(1);
      setScoreText(`${formatScoreLead(result.rootScoreLead)} · 黑胜率 ${win}%`);
      setShowTerritory(true);
      scoredAtMoveCountRef.current = useGameStore.getState().moveHistory.length;
    } finally {
      setScoreBusy(false);
    }
  }, [playMode, runAnalysis, toggleAnalysisMode, updateSettings]);

  // The score and the territory shading belong to the position that was
  // counted. Once anyone plays, both are stale and disappear together.
  useEffect(() => {
    if (scoredAtMoveCountRef.current === null) return;
    if (moveHistory.length === scoredAtMoveCountRef.current) return;
    scoredAtMoveCountRef.current = null;
    setScoreText(null);
    setShowTerritory(false);
    // A move ends score review: leave analysis mode as well, otherwise the
    // board would keep running automatic analysis on the new position.
    if (useGameStore.getState().isAnalysisMode) toggleAnalysisMode();
  }, [moveHistory.length, toggleAnalysisMode]);

  const commitThinkTime = useCallback(() => {
    const seconds = Number(thinkSecondsDraft);
    if (Number.isFinite(seconds) && seconds > 0) {
      // Time is the controlling limit, so leave the visit cap far above what
      // the engine can reach inside that window.
      updateSettings({
        katagoMaxTimeMs: Math.round(Math.min(300, Math.max(1, seconds)) * 1000),
        katagoVisits: 200000,
      });
    } else {
      setThinkSecondsDraft(String(Math.round(useGameStore.getState().settings.katagoMaxTimeMs / 1000)));
    }
  }, [thinkSecondsDraft, updateSettings]);

  const handleTogglePause = useCallback(() => {    setPausedAi((wasPaused) => {
      const nextPaused = !wasPaused;
      if (playMode !== 'pvp') {
        useGameStore.setState({
          isAiPlaying: !nextPaused,
          aiColor: playMode === 'pva' ? other(humanColor) : currentPlayer,
        });
      }
      return nextPaused;
    });
  }, [playMode, humanColor, currentPlayer]);

  const turnLabel = useMemo(() => {
    const side = playerName(currentPlayer);
    if (playMode === 'aiai' && !endState) return `轮到 ${side}方（AI）`;
    if (playMode === 'pva' && currentPlayer === aiColor) return `轮到 ${side}方（AI 思考中）`;
    return `轮到 ${side}方`;
  }, [currentPlayer, playMode, aiColor, endState]);

  const territory = showTerritory ? analysisData?.territory ?? null : null;

  return (
    <div className="flex h-dvh min-h-0 flex-col bg-[var(--ui-bg)] text-[var(--ui-text)]">
      <header className="flex items-center justify-between gap-2 border-b border-[var(--ui-border)] bg-[var(--ui-bar)] px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="text-base font-semibold tracking-wide">围棋</span>
          <span className="text-xs text-[var(--ui-text-muted)]">
            {playMode === 'pvp'
              ? '人人对弈'
              : playMode === 'pva'
                ? `人对 AI · 你执${humanColor === 'black' ? '黑' : '白'}`
                : 'AI 对 AI'}
          </span>
        </div>

        <button
          type="button"
          className="rounded border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] px-3 py-1 text-sm enabled:hover:bg-[var(--ui-surface-2)]"
          onClick={() => setSettingsOpen(true)}
        >
          设置
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col">
        <div
          ref={boardAreaRef}
          className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-2"
        >
          <div className="relative shrink-0" style={{ width: boardPx, height: boardPx }}>
            <GoBoard
              hoveredMove={null}
              onHoverMove={() => {}}
              pvUpToMove={null}
              uiMode={isAnalysisMode ? 'analyze' : 'play'}
              scoreTerritory={territory}
              scoringMode={false}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-3 py-1 text-xs text-[var(--ui-text-muted)]">
          <span className="font-medium text-[var(--ui-text)]">{endState ? `对局结束：${endState}` : turnLabel}</span>
          <span>第 {moveHistory.length} 手</span>
          <span>提子 黑 {capturedWhite} / 白 {capturedBlack}</span>
          <span>贴目 {komi}</span>
          <span>{engineLabel(engineStatus)}{engineBackend ? ` · ${engineBackend}` : ''}</span>
          {isAiThinking && <span className="text-[var(--ui-accent)]">AI 思考中…</span>}
        </div>

        {scoreText && (
          <div className="px-3 pb-1 text-center text-sm font-medium text-[var(--ui-accent)]">{scoreText}</div>
        )}

        <footer className="flex flex-wrap items-center justify-center gap-2 border-t border-[var(--ui-border)] bg-[var(--ui-bar)] px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            className="rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] px-4 py-2 text-sm enabled:hover:bg-[var(--ui-surface-2)] disabled:opacity-40"
            onClick={handleUndo}
            disabled={moveHistory.length === 0}
          >
            悔棋
          </button>
          <button
            type="button"
            className="rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] px-4 py-2 text-sm enabled:hover:bg-[var(--ui-surface-2)] disabled:opacity-40"
            onClick={() => {
              passTurn();
              setScoreText(null);
            }}
            disabled={!!endState}
          >
            停一手
          </button>
          <button
            type="button"
            className="rounded-md border border-[var(--ui-accent)] bg-[var(--ui-accent-soft)] px-4 py-2 text-sm font-semibold text-[var(--ui-accent)] enabled:hover:brightness-110 disabled:opacity-50"
            onClick={() => void handleScore()}
            disabled={scoreBusy}
          >
            {scoreBusy ? '统计中…' : '统计目数'}
          </button>
          <button
            type="button"
            className="rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] px-4 py-2 text-sm enabled:hover:bg-[var(--ui-surface-2)]"
            onClick={handleNewGame}
          >
            新对局
          </button>
          {playMode !== 'pvp' && (
            <button
              type="button"
              className="rounded-md border border-[var(--ui-border-strong)] bg-[var(--ui-surface)] px-4 py-2 text-sm enabled:hover:bg-[var(--ui-surface-2)]"
              onClick={handleTogglePause}
            >
              {pausedAi ? '继续 AI' : playMode === 'aiai' ? '暂停 AI 对弈' : '暂停 AI'}
            </button>
          )}
        </footer>
      </div>

      {notification && (
        <div className="pointer-events-none fixed inset-x-0 bottom-24 z-40 flex justify-center px-4">
          <div className="pointer-events-auto flex max-w-xl items-center gap-3 rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-panel)] px-4 py-2 text-sm shadow-lg">
            <span>{notification.message}</span>
            <button
              type="button"
              className="text-[var(--ui-text-muted)] hover:text-[var(--ui-text)]"
              onClick={clearNotification}
            >
              关闭
            </button>
          </div>
        </div>
      )}

      {settingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-xl border border-[var(--ui-border-strong)] bg-[var(--ui-panel)] p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold">设置</h2>
              <button
                type="button"
                className="rounded border border-[var(--ui-border)] px-2 py-1 text-sm"
                onClick={() => setSettingsOpen(false)}
              >
                关闭
              </button>
            </div>

            <section className="space-y-3">
              <h3 className="text-sm font-semibold text-[var(--ui-text-muted)]">对局</h3>
              <label className="flex items-center justify-between gap-3 text-sm">
                对弈模式
                <select
                  className="rounded border border-[var(--ui-border)] bg-[var(--ui-input)] px-2 py-1"
                  value={playMode}
                  onChange={(event) => setPlayMode(event.target.value as PlayMode)}
                >
                  <option value="pvp">人人对弈</option>
                  <option value="pva">人对 AI</option>
                  <option value="aiai">AI 对 AI</option>
                </select>
              </label>
              {playMode === 'pva' && (
                <label className="flex items-center justify-between gap-3 text-sm">
                  我执
                  <select
                    className="rounded border border-[var(--ui-border)] bg-[var(--ui-input)] px-2 py-1"
                    value={humanColor}
                    onChange={(event) => setHumanColor(event.target.value as Player)}
                  >
                    <option value="black">黑</option>
                    <option value="white">白</option>
                  </select>
                </label>
              )}
              <label className="flex items-center justify-between gap-3 text-sm">
                棋盘大小
                <select
                  className="rounded border border-[var(--ui-border)] bg-[var(--ui-input)] px-2 py-1"
                  value={boardSize}
                  onChange={(event) => setBoardSize(Number(event.target.value) as BoardSize)}
                >
                  {BOARD_SIZES.map((size) => (
                    <option key={size} value={size}>{size} 路</option>
                  ))}
                </select>
              </label>
              <label className="flex items-center justify-between gap-3 text-sm">
                贴目
                <input
                  type="number"
                  step={0.5}
                  className="w-24 rounded border border-[var(--ui-border)] bg-[var(--ui-input)] px-2 py-1"
                  value={draftKomi}
                  onChange={(event) => setDraftKomi(Number(event.target.value))}
                />
              </label>
              <label className="flex items-center justify-between gap-3 text-sm">
                让子
                <select
                  className="rounded border border-[var(--ui-border)] bg-[var(--ui-input)] px-2 py-1"
                  value={handicap}
                  onChange={(event) => setHandicap(Number(event.target.value))}
                >
                  {[0, 2, 3, 4, 5, 6, 7, 8, 9].map((count) => (
                    <option key={count} value={count}>{count} 子</option>
                  ))}
                </select>
              </label>
              <label className="flex items-center justify-between gap-3 text-sm">
                规则
                <select
                  className="rounded border border-[var(--ui-border)] bg-[var(--ui-input)] px-2 py-1"
                  value={rules}
                  onChange={(event) => setRules(event.target.value as GameRules)}
                >
                  {RULES.map((rule) => (
                    <option key={rule.value} value={rule.value}>{rule.label}</option>
                  ))}
                </select>
              </label>
              <p className="text-xs text-[var(--ui-text-muted)]">
                棋盘、贴目、让子和规则在点击“新对局”后生效。
              </p>
            </section>

            <section className="mt-5 space-y-3">
              <h3 className="text-sm font-semibold text-[var(--ui-text-muted)]">AI 与引擎</h3>
              <label className="flex items-center justify-between gap-3 text-sm">
                计算后端
                <select
                  className="rounded border border-[var(--ui-border)] bg-[var(--ui-input)] px-2 py-1"
                  value={settings.katagoBackend}
                  onChange={(event) => {
                    updateSettings({ katagoBackend: event.target.value as KataGoBackendPreference });
                  }}
                >
                  {BACKENDS.map((backend) => (
                    <option key={backend.value} value={backend.value}>{backend.label}</option>
                  ))}
                </select>
              </label>
              <p className="text-xs text-[var(--ui-text-muted)]">
                WebGPU 更快；浏览器不支持时会自动回退到 WASM。切换后下一次 AI 落子或分析生效。
              </p>
              <label className="flex items-center justify-between gap-3 text-sm">
                思考时间（秒）
                <input
                  type="number"
                  min={1}
                  max={300}
                  step={1}
                  className="w-28 rounded border border-[var(--ui-border)] bg-[var(--ui-input)] px-2 py-1"
                  value={thinkSecondsDraft}
                  onChange={(event) => setThinkSecondsDraft(event.target.value)}
                  onBlur={commitThinkTime}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') commitThinkTime();
                  }}
                />
              </label>
              <label className="flex items-center justify-between gap-3 text-sm">
                落子确认
                <input
                  type="checkbox"
                  checked={settings.moveConfirmation}
                  onChange={(event) => updateSettings({ moveConfirmation: event.target.checked })}
                />
              </label>
              <p className="text-xs text-[var(--ui-text-muted)]">
                开启后需要在同一交叉点连续点击两次才落子，避免误触。
              </p>
              <label className="flex items-center justify-between gap-3 text-sm">
                显示坐标
                <input
                  type="checkbox"
                  checked={settings.showCoordinates}
                  onChange={(event) => updateSettings({ showCoordinates: event.target.checked })}
                />
              </label>
            </section>

            <div className="mt-6 flex justify-between gap-2">
              <button
                type="button"
                className="rounded-md border border-[var(--ui-accent)] bg-[var(--ui-accent-soft)] px-4 py-2 text-sm font-semibold text-[var(--ui-accent)]"
                onClick={() => {
                  commitThinkTime();
                  setSettingsOpen(false);
                  handleNewGame();
                }}
              >
                保存并开始新对局
              </button>
              <button
                type="button"
                className="rounded-md border border-[var(--ui-border)] px-4 py-2 text-sm"
                onClick={() => {
                  commitThinkTime();
                  setSettingsOpen(false);
                }}
              >
                完成
              </button>
            </div>
          </div>
        </div>
      )}

      <PwaInstallBanner />
    </div>
  );
};
