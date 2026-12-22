import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Book, TABS } from './components/Book';
import type { BookTab } from './components/Book';
import { OfflineSheet, PauseSheet, RebirthSheet, VictorySheet } from './components/Dialogs';
import { Hud } from './components/Hud';
import { MergeGrid } from './components/MergeGrid';
import { TitleScreen } from './components/TitleScreen';
import { Upgrades, canAfford, getOffers } from './components/Upgrades';
import { Rebirth } from './components/icons';
import type { SkillId } from './game/combat';
import { GameEngine } from './game/engine';
import { HEROES } from './game/squad';
import type { GameSnapshot, MergeBurstEvent, OfflineEarningsInfo, UiCard } from './game/types';
import { Stage3D, canDraw } from './view/stage3d';
import { requestThumb } from './view/thumbs';

const BURST_TIME = 860;

export default function App() {
  const stage = useRef<HTMLDivElement>(null);
  const paint = useRef<HTMLCanvasElement>(null);
  const letters = useRef<HTMLCanvasElement>(null);
  const [engine, setEngine] = useState<GameEngine | null>(null);
  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null);
  const [bursts, setBursts] = useState<MergeBurstEvent[]>([]);
  const [cards, setCards] = useState<UiCard[]>([]);
  const [book, setBook] = useState<BookTab | null>(null);
  const [rebirth, setRebirth] = useState(false);
  const [offline, setOffline] = useState<OfflineEarningsInfo | null>(null);
  const [hadSave, setHadSave] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const drawable = useMemo(canDraw, []);

  useEffect(() => {
    if (!drawable || !stage.current || !paint.current || !letters.current) return;
    const host = stage.current;
    const game = new GameEngine(
      setSnapshot,
      (burst) => {
        setBursts((list) => [...list, burst]);
        window.setTimeout(() => setBursts((list) => list.filter((b) => b.id !== burst.id)), BURST_TIME);
      },
      (card) => setCards((list) => [...list, card])
    );
    const view = new Stage3D(game, host, paint.current, letters.current);
    game.attachView(view);
    setEngine(game);
    setSnapshot(game.getSnapshot());
    setHadSave(game.hasSavedRun());
    if (import.meta.env.DEV) Object.assign(window, { __game: { engine: game, stage: view } });

    const observer = new ResizeObserver(() => game.resize());
    observer.observe(host);
    const onVisibility = () => {
      const haul = game.setHidden(document.hidden);
      if (haul) setOffline(haul);
    };
    const onLeave = () => game.persist();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onLeave);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onLeave);
      game.persist();
      game.detachView();
    };
  }, [drawable]);

  const phase = snapshot?.phase ?? 'TITLE';
  const best = snapshot?.highestTierMerged ?? 1;

  // Have the next few guns, and then the cast, photographed before they are needed.
  useEffect(() => {
    for (let tier = best + 3; tier > 0; tier--) requestThumb({ kind: 'gun', tier });
    HEROES.forEach(({ prop }, index) => requestThumb({ kind: 'hero', index, tier: prop }));
  }, [best]);

  useEffect(() => {
    if (phase === 'TITLE') return;
    setLeaving(false);
    const waiting = engine?.getPendingOffline();
    if (waiting) setOffline(waiting);
  }, [phase === 'TITLE', engine]);

  const play = (newRun: boolean) => {
    if (!engine || leaving) return;
    setLeaving(true);
    engine.startGame(newRun);
  };

  // ---- keyboard

  const steer = useRef(new Set<string>());
  useEffect(() => {
    if (!engine) return;
    const side: Record<string, number> = { KeyA: -1, ArrowLeft: -1, KeyD: 1, ArrowRight: 1 };
    const applySteer = () => {
      let dir = 0;
      // The key pressed last wins, so quick direction changes feel right.
      for (const code of steer.current) dir = side[code];
      engine.setSteer(dir);
    };
    const onDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
      // Space and Enter belong to whatever button has the keyboard focus.
      const focused = document.activeElement instanceof HTMLButtonElement && document.activeElement.matches(':focus-visible');
      if (engine.phase === 'TITLE' && (e.code === 'Enter' || e.code === 'Space') && !focused) {
        e.preventDefault();
        setLeaving(true);
        engine.startGame();
      }
      if (engine.phase !== 'PLAYING') return;
      if (e.code in side) {
        e.preventDefault();
        steer.current.delete(e.code);
        steer.current.add(e.code);
        applySteer();
        return;
      }
      switch (e.code) {
        case 'Space':
          if (focused) return;
          e.preventDefault();
          engine.buyGun();
          break;
        case 'KeyB':
          engine.buyGun();
          break;
        case 'KeyM':
          if (!e.repeat) engine.mergeAll();
          break;
        case 'KeyU':
          setBook('upgrades');
          break;
        case 'KeyH':
          setBook('heroes');
          break;
        case 'KeyT':
          if (!e.repeat) engine.toggleAutoAdvance();
          break;
        case 'Digit1':
        case 'Digit2':
        case 'Digit3':
          if (!e.repeat) engine.useSkill((Number(e.code.slice(5)) - 1) as SkillId);
          break;
        case 'Escape':
          // Otherwise the same key press closes the page it has just opened.
          e.preventDefault();
          engine.pause();
          break;
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (steer.current.delete(e.code)) applySteer();
    };
    const release = () => {
      steer.current.clear();
      applySteer();
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', release);
    };
  }, [engine]);

  // ---- stable handlers for the memoised rack

  const onBuy = useCallback(() => engine?.buyGun() ?? false, [engine]);
  const onMergeAll = useCallback(() => void engine?.mergeAll(), [engine]);
  const onMove = useCallback((from: number, to: number) => void engine?.moveOrMerge(from, to), [engine]);
  const onSell = useCallback((index: number) => void engine?.sellSlot(index), [engine]);
  const onCardDone = useCallback((id: number) => setCards((list) => list.filter((c) => c.id !== id)), []);

  if (!drawable) {
    return (
      <div className="game place-items-center p-6">
        <div className="sheet max-w-sm p-6">
          <h1 className="font-comic text-[34px] leading-none">No picture!</h1>
          <p className="mt-3 text-[16px] leading-snug">Merge Gun 100 draws its comic in 3D and needs WebGL 2, which is switched off or missing here. Turn on hardware acceleration in your browser settings, or try another browser.</p>
        </div>
      </div>
    );
  }

  const playing = phase !== 'TITLE';
  const offers = snapshot ? getOffers(snapshot) : [];
  return (
    <div className="game" data-view={playing ? 'play' : 'cover'}>
      <main className="arena">
        <div
          ref={stage}
          className="stage"
          data-aim={phase === 'PLAYING' || undefined}
          onPointerDown={(e) => {
            if (!engine || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            engine.pointerDown(e.pointerId, e.clientX, e.clientY);
          }}
          onPointerMove={(e) => engine?.pointerMove(e.pointerId, e.clientX)}
          onPointerUp={(e) => engine?.pointerUp(e.pointerId)}
          onPointerCancel={(e) => engine?.pointerUp(e.pointerId)}
        >
          <canvas ref={paint} />
          <canvas ref={letters} />
        </div>
        {engine && snapshot && playing && <Hud snapshot={snapshot} engine={engine} cards={cards} onCardDone={onCardDone} onOpenShop={() => setBook('shop')} />}
      </main>

      {engine && snapshot && playing && (
        <aside className="desk">
          <MergeGrid
            grid={snapshot.grid}
            activeSlotIndices={snapshot.activeSlotIndices}
            squad={snapshot.squad}
            buyTier={snapshot.buyTier}
            buyCost={snapshot.buyCost}
            gold={snapshot.gold}
            gridFull={snapshot.gridFull}
            hasMergeablePair={snapshot.hasMergeablePair}
            mergeBursts={bursts}
            onBuy={onBuy}
            onMergeAll={onMergeAll}
            onMoveOrMerge={onMove}
            onSell={onSell}
          />
          <Upgrades snapshot={snapshot} onBuy={(kind) => engine.buyUpgrade(kind)} className="is-inline" />
          <nav className="shelf" aria-label="More">
            {TABS.map(({ id, label, Icon }) => (
              <button key={id} type="button" className={`btn shelf-${id}`} onClick={() => setBook(id)}>
                <Icon className="shelf-icon" />
                <span>{label}</span>
                {id === 'upgrades' && offers.some((o) => canAfford(snapshot, o)) && <i className="badge" title="You can afford an upgrade" />}
                {id === 'heroes' && snapshot.benchNews && <i className="badge" title="A new hero is on the bench" />}
              </button>
            ))}
            <button type="button" className="btn" onClick={() => setRebirth(true)}>
              <Rebirth className="shelf-icon" />
              <span>Rebirth</span>
              {snapshot.rebirthUnlocked && <i className="badge" title="Rebirth is ready" />}
            </button>
          </nav>
        </aside>
      )}

      {snapshot && !playing && (
        <TitleScreen
          snapshot={snapshot}
          hasSavedRun={hadSave}
          leaving={leaving}
          onPlay={() => play(false)}
          onNewRun={() => play(true)}
          onToggleMute={() => engine?.toggleMute()}
          onToggleMusic={() => engine?.toggleMusic()}
        />
      )}

      {engine && snapshot && playing && (
        <>
          {book && (
            <Book
              snapshot={snapshot}
              tab={book}
              onTab={setBook}
              onClose={() => setBook(null)}
              onBuyUpgrade={(kind) => engine.buyUpgrade(kind)}
              onBuyPremiumPack={() => engine.buyPremiumPack()}
              onBuySpeed3xPack={() => engine.buySpeed3xPack()}
              onJumpToStage={(target) => engine.jumpToStage(target)}
              onToggleAuto={() => engine.toggleAutoAdvance()}
              onSwapHeroes={(a, b) => engine.swapHeroes(a, b)}
              onSeeBench={() => engine.seeBench()}
            />
          )}
          {rebirth && (
            <RebirthSheet
              snapshot={snapshot}
              onClose={() => setRebirth(false)}
              onRebirth={() => {
                setRebirth(false);
                engine.performRebirth();
              }}
            />
          )}
          {phase === 'PAUSED' && <PauseSheet snapshot={snapshot} engine={engine} />}
          {phase === 'VICTORY' && <VictorySheet snapshot={snapshot} engine={engine} />}
          {offline && phase === 'PLAYING' && (
            <OfflineSheet
              info={offline}
              onClaim={() => {
                setOffline(null);
                engine.claimOfflineEarnings();
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
