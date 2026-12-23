import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  createInitialGameState,
  injectSandboxCard,
  setSandboxCoin,
} from './game/engine.js';
import {
  commitOnlineGameAction,
  sendRoomInteraction,
} from './firebase/onlineGame.js';
import { useOnlineSession } from './hooks/useOnlineSession.js';
import {
  loadProfile,
  resetStatsInProfile,
  saveProfile,
} from './utils/storage.js';
import { setAudioPreferences } from './utils/sound.js';
import Lobby from './components/Lobby.jsx';
import GameBoard from './components/GameBoard.jsx';
import AuthModal from './components/AuthModal.jsx';
import OnlineHubModal from './components/OnlineHubModal.jsx';
import RoomLobbyModal from './components/RoomLobbyModal.jsx';
import InviteToast from './components/InviteToast.jsx';

export default function App() {
  const [profile, setProfile] = useState(() => loadProfile());
  const [localConfig, setLocalConfig] = useState(null);
  const [localGame, setLocalGame] = useState(null);
  const [localMatchKey, setLocalMatchKey] = useState(0);

  const recordedMatchKeyRef = useRef(null);

  const updateProfile = useCallback((patch) => {
    setProfile((prev) => {
      const next = { ...prev, ...patch };
      saveProfile(next);
      return next;
    });
  }, []);

  const handleResetStats = useCallback(() => {
    setProfile((prev) => resetStatsInProfile(prev));
  }, []);

  // Sync audio & haptics preferences globally
  useEffect(() => {
    setAudioPreferences({
      sound: profile.soundEnabled,
      haptics: profile.hapticsEnabled,
    });
  }, [profile.soundEnabled, profile.hapticsEnabled]);

  const clearLocalMatch = useCallback(() => {
    setLocalGame(null);
  }, []);

  const syncPlayerName = useCallback(
    (username) => updateProfile({ playerName: username }),
    [updateProfile]
  );

  // Firebase Auth, Realtime Presence, Rooms & Invites encapsulated in custom hook
  const online = useOnlineSession({
    profile,
    onSyncPlayerName: syncPlayerName,
    isInLocalMatch: Boolean(localGame),
    onLeaveLocalMatch: clearLocalMatch,
  });

  const activeGame = online.isOnlineMatch
    ? online.activeRoom.gameState
    : localGame;
  const myPlayerId = online.isOnlineMatch ? online.onlineUser.uid : 'human';
  const onlineRoomCode = online.activeRoom?.code || null;
  const currentMatchKey = online.isOnlineMatch
    ? `${onlineRoomCode}_${online.activeRoom.matchId || 'online'}`
    : `local_${localMatchKey}`;

  // Unified state updater (local React state vs atomic Firebase transaction)
  const dispatchGameAction = useCallback(
    (reducerFn) => {
      if (online.isOnlineMatch && onlineRoomCode) {
        commitOnlineGameAction(onlineRoomCode, reducerFn).catch(() => {});
      } else {
        setLocalGame((prev) => (prev ? reducerFn(prev) : prev));
      }
    },
    [online.isOnlineMatch, onlineRoomCode]
  );

  // Record match stats once per finished match (local + cloud)
  const { recordCloudResult } = online;
  useEffect(() => {
    if (!activeGame || activeGame.phase !== 'game_over') return;
    if (recordedMatchKeyRef.current === currentMatchKey) return;
    recordedMatchKeyRef.current = currentMatchKey;

    const won = activeGame.winnerId === myPlayerId;
    setProfile((prev) => {
      const next = {
        ...prev,
        stats: {
          ...prev.stats,
          gamesPlayed: prev.stats.gamesPlayed + 1,
          wins: prev.stats.wins + (won ? 1 : 0),
        },
      };
      saveProfile(next);
      return next;
    });

    recordCloudResult({ won });
  }, [activeGame, currentMatchKey, myPlayerId, recordCloudResult]);

  const startLocalGame = (newConfig) => {
    setLocalConfig(newConfig);
    setLocalMatchKey((k) => k + 1);
    setLocalGame(createInitialGameState(newConfig));
  };

  const restartLocalGame = () => {
    if (!localConfig) return;
    setLocalMatchKey((k) => k + 1);
    setLocalGame(createInitialGameState(localConfig));
  };

  const handleSendRoomInteraction = useCallback(
    (typeId) => {
      if (!online.isOnlineMatch || !onlineRoomCode || !online.onlineUser) return;
      sendRoomInteraction(onlineRoomCode, {
        type: typeId,
        fromUid: online.onlineUser.uid,
        fromName: `@${online.onlineUser.username}`,
        fromAvatar: online.onlineUser.avatar,
      }).catch(() => {});
    },
    [online.isOnlineMatch, onlineRoomCode, online.onlineUser]
  );

  return (
    <>
      {activeGame ? (
        <GameBoard
          key={currentMatchKey}
          activeGame={activeGame}
          myPlayerId={myPlayerId}
          isOnlineMatch={online.isOnlineMatch}
          isOnlineHost={online.isOnlineHost}
          roomCode={onlineRoomCode}
          roomInteraction={online.activeRoom?.interaction || null}
          onSendInteraction={handleSendRoomInteraction}
          profile={profile}
          onUpdateProfile={updateProfile}
          onResetStats={handleResetStats}
          dispatchGameAction={dispatchGameAction}
          onRestartLocal={restartLocalGame}
          onExitLocal={clearLocalMatch}
          onReturnOnlineToLobby={online.returnOnlineToLobby}
          onLeaveOnlineRoom={online.leaveCurrentRoom}
          onInjectSandboxCard={(targetId, spec) =>
            setLocalGame((prev) =>
              prev ? injectSandboxCard(prev, targetId, spec) : prev
            )
          }
          onSetSandboxCoin={(targetId, side) =>
            setLocalGame((prev) =>
              prev ? setSandboxCoin(prev, targetId, side) : prev
            )
          }
        />
      ) : (
        <>
          <Lobby
            profile={profile}
            onlineUser={online.onlineUser}
            onlinePlayersCount={online.onlinePlayers.length}
            authLoading={online.authLoading}
            onOpenOnline={online.openOnline}
            onUpdateProfile={updateProfile}
            onResetStats={handleResetStats}
            onStart={startLocalGame}
          />

          {online.showAuthModal && (
            <AuthModal
              onSuccess={online.handleAuthSuccess}
              onClose={() => online.setShowAuthModal(false)}
            />
          )}

          {online.showOnlineHub && online.onlineUser && (
            <OnlineHubModal
              onlineUser={online.onlineUser}
              onlinePlayers={online.onlinePlayers}
              invitedUids={online.invitedUids}
              roomBusy={online.roomBusy}
              roomError={online.roomError}
              onClearRoomError={online.clearRoomError}
              onCreateRoom={online.createNewRoom}
              onJoinRoom={online.joinRoomByCode}
              onQuickInvite={online.quickInviteFromHub}
              onChangeAvatar={online.changeCloudAvatar}
              onLogout={online.logoutOnline}
              onClose={() => {
                online.clearRoomError();
                online.setShowOnlineHub(false);
              }}
            />
          )}

          {online.activeRoom &&
            online.activeRoom.status === 'waiting' &&
            online.onlineUser && (
              <RoomLobbyModal
                room={online.activeRoom}
                myUser={online.onlineUser}
                onlinePlayers={online.onlinePlayers}
                invitedUids={online.invitedUids}
                onToggleReady={online.toggleRoomReady}
                onChangeCoin={online.changeRoomCoin}
                onUpdateSettings={online.updateActiveRoomSettings}
                onKickMember={online.kickRoomMember}
                onSendInvite={online.sendInviteInRoom}
                onStartOnlineMatch={online.startOnlineMatch}
                onLeaveRoom={online.leaveCurrentRoom}
              />
            )}
        </>
      )}

      <InviteToast
        invites={online.incomingInvites}
        onAccept={online.acceptInvite}
        onDecline={online.declineInvite}
      />
    </>
  );
}
