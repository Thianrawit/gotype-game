import { useEffect, useState } from 'react';
import { CountdownOverlay } from './components/CountdownOverlay';
import { soundEngine } from './engine/soundEngine';
import { useRoom } from './hooks/useRoom';
import { HomePage } from './pages/HomePage';
import { HostRaceView } from './pages/HostRaceView';
import { JoinFlow } from './pages/JoinFlow';
import { LobbyPage } from './pages/LobbyPage';
import { PlayerRaceView } from './pages/PlayerRaceView';
import { ResultsPage } from './pages/ResultsPage';

type LocalScreen = 'home' | 'join';

export function App() {
  const room = useRoom();
  const [localScreen, setLocalScreen] = useState<LocalScreen>('home');

  // Classroom-safe audio defaults: Host = Unmuted, Player = Muted
  const role = room.session?.role ?? null;
  useEffect(() => {
    if (role === 'host') {
      soundEngine.setMuted(false);
    } else if (role === 'player') {
      soundEngine.setMuted(true);
    } else {
      soundEngine.stopBgm();
    }
  }, [role]);

  // Unlock Web Audio API on first user gesture
  useEffect(() => {
    const unlock = () => soundEngine.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  if (room.session) {
    if (room.status === 'lobby' || room.status === 'countdown') {
      return (
        <>
          <LobbyPage room={room} />
          {room.status === 'countdown' && (
            <CountdownOverlay
              raceStartAt={room.raceStartAt}
              onTickSound={(step) => soundEngine.playCountdownBeep(step)}
            />
          )}
        </>
      );
    }

    if (room.status === 'racing') {
      return room.session.role === 'host' ? (
        <HostRaceView room={room} />
      ) : (
        <PlayerRaceView room={room} />
      );
    }

    return <ResultsPage room={room} />;
  }

  if (localScreen === 'join') {
    return (
      <JoinFlow
        onBack={() => setLocalScreen('home')}
        onJoinRoom={async (code, name, charId) => {
          await room.joinRoom(code, name, charId);
          setLocalScreen('home');
        }}
      />
    );
  }

  return (
    <HomePage
      onCreateRoom={() => {
        soundEngine.unlock();
        void room.createRoom();
      }}
      onOpenJoin={() => {
        soundEngine.unlock();
        setLocalScreen('join');
      }}
      notice={room.notice}
      onDismissNotice={room.clearNotice}
    />
  );
}

export default App;
