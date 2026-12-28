import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  commitOnlineGameAction,
  sendRoomChatMessage,
  sendRoomInteraction,
} from './firebase/onlineGame.js';
import { useOnlineSession } from './hooks/useOnlineSession.js';
import { loadProfile, saveProfile } from './utils/storage.js';
import { setAudioPreferences, sfx } from './utils/sound.js';
import AuthScreen from './components/AuthScreen.jsx';
import Lobby from './components/Lobby.jsx';
import GameBoard from './components/GameBoard.jsx';
import RoomLobbyModal from './components/RoomLobbyModal.jsx';
import RoomChatModal from './components/RoomChatModal.jsx';
import InviteToast from './components/InviteToast.jsx';

export default function App() {
  const [profile, setProfile] = useState(() => loadProfile());
  const [showRoomChat, setShowRoomChat] = useState(false);
  const [seenChatCount, setSeenChatCount] = useState(0);
  const [chatPreviewMsg, setChatPreviewMsg] = useState(null);

  const recordedMatchKeyRef = useRef(null);
  const lastNotifiedChatIdRef = useRef(null);
  const chatPreviewTimerRef = useRef(null);

  const updateProfile = useCallback((patch) => {
    setProfile((prev) => {
      const next = { ...prev, ...patch };
      saveProfile(next);
      return next;
    });
  }, []);

  // Sync audio & haptics preferences globally
  useEffect(() => {
    setAudioPreferences({
      sound: profile.soundEnabled,
      haptics: profile.hapticsEnabled,
    });
  }, [profile.soundEnabled, profile.hapticsEnabled]);

  // Unified Firebase Auth, Realtime Presence, Rooms (Bots & Friends) & Invites
  const online = useOnlineSession({ profile });

  const activeGame = online.isOnlineMatch ? online.activeRoom.gameState : null;
  const myPlayerId = online.onlineUser?.uid || null;
  const onlineRoomCode = online.activeRoom?.code || null;
  const currentMatchKey = online.isOnlineMatch
    ? `${onlineRoomCode}_${online.activeRoom.matchId || 'online'}`
    : null;

  // Atomic Firebase transaction state updater
  const dispatchGameAction = useCallback(
    (reducerFn) => {
      if (!online.isOnlineMatch || !onlineRoomCode) return;
      commitOnlineGameAction(onlineRoomCode, reducerFn).catch(() => {});
    },
    [online.isOnlineMatch, onlineRoomCode]
  );

  // Record match stats once per finished match in unified Firebase counter (Bots + Humans)
  const { recordCloudResult } = online;
  useEffect(() => {
    if (!activeGame || activeGame.phase !== 'game_over' || !currentMatchKey) return;
    if (recordedMatchKeyRef.current === currentMatchKey) return;
    recordedMatchKeyRef.current = currentMatchKey;

    const won = activeGame.winnerId === myPlayerId;
    recordCloudResult({ won });
  }, [activeGame, currentMatchKey, myPlayerId, recordCloudResult]);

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

  const roomChatMessages = online.activeRoom?.chatMessages || [];
  const latestChatMsg = roomChatMessages[roomChatMessages.length - 1] || null;
  const unreadChatCount =
    showRoomChat || !onlineRoomCode
      ? 0
      : Math.max(0, roomChatMessages.length - seenChatCount);

  const handleOpenRoomChat = useCallback(() => {
    setChatPreviewMsg(null);
    setSeenChatCount(roomChatMessages.length);
    setShowRoomChat(true);
  }, [roomChatMessages.length]);

  const handleCloseRoomChat = useCallback(() => {
    setSeenChatCount(roomChatMessages.length);
    setShowRoomChat(false);
  }, [roomChatMessages.length]);

  const handleSendRoomChat = useCallback(
    async (text) => {
      if (!onlineRoomCode || !online.onlineUser) return;
      await sendRoomChatMessage(onlineRoomCode, {
        fromUid: online.onlineUser.uid,
        fromName: `@${online.onlineUser.username}`,
        fromAvatar: online.onlineUser.avatar,
        text,
      });
    },
    [onlineRoomCode, online.onlineUser]
  );

  const handleLeaveRoom = useCallback(() => {
    setShowRoomChat(false);
    setSeenChatCount(0);
    setChatPreviewMsg(null);
    online.leaveCurrentRoom();
  }, [online]);

  // Notify with a soft ping + clickable preview bubble when a friend chats while chat is closed
  useEffect(() => {
    if (!onlineRoomCode || !latestChatMsg?.id) return undefined;
    if (latestChatMsg.id === lastNotifiedChatIdRef.current) return undefined;
    lastNotifiedChatIdRef.current = latestChatMsg.id;

    if (showRoomChat) {
      const t = setTimeout(() => setSeenChatCount(roomChatMessages.length), 0);
      return () => clearTimeout(t);
    }

    if (
      latestChatMsg.fromUid !== online.onlineUser?.uid &&
      (!latestChatMsg.createdAt || Date.now() - latestChatMsg.createdAt < 10000)
    ) {
      sfx.chatPing();
      const showT = setTimeout(() => {
        setChatPreviewMsg(latestChatMsg);
        if (chatPreviewTimerRef.current) clearTimeout(chatPreviewTimerRef.current);
        chatPreviewTimerRef.current = setTimeout(() => {
          setChatPreviewMsg((curr) =>
            curr?.id === latestChatMsg.id ? null : curr
          );
        }, 3600);
      }, 0);
      return () => clearTimeout(showT);
    }

    return undefined;
  }, [
    onlineRoomCode,
    latestChatMsg,
    showRoomChat,
    roomChatMessages.length,
    online.onlineUser?.uid,
  ]);

  useEffect(() => {
    return () => {
      if (chatPreviewTimerRef.current) clearTimeout(chatPreviewTimerRef.current);
    };
  }, []);

  // Pantalla 0: Splash mientras Firebase restaura la sesión
  if (online.authLoading) {
    return (
      <div className="splash-screen-shell">
        <div className="splash-card">
          <div className="logo-badge home-logo">
            <span className="logo-uno">UNO</span>
            <span className="logo-mercy">SHOW &apos;EM NO MERCY</span>
          </div>
          <div className="splash-loader">
            <span className="splash-dot" />
            <span>Verificando sesión...</span>
          </div>
        </div>
      </div>
    );
  }

  // Pantalla 1: Acceso obligatorio (Login / Registro)
  if (!online.onlineUser) {
    return <AuthScreen onSuccess={online.handleAuthSuccess} />;
  }

  return (
    <>
      {/* Pantalla 4: Mesa de Juego */}
      {activeGame ? (
        <GameBoard
          key={currentMatchKey}
          activeGame={activeGame}
          myPlayerId={myPlayerId}
          isOnlineMatch
          isOnlineHost={online.isOnlineHost}
          roomCode={onlineRoomCode}
          roomInteraction={online.activeRoom?.interaction || null}
          disconnectedTimers={online.disconnectedTimers}
          onSendInteraction={handleSendRoomInteraction}
          unreadChatCount={unreadChatCount}
          onOpenChat={handleOpenRoomChat}
          profile={profile}
          onUpdateProfile={updateProfile}
          dispatchGameAction={dispatchGameAction}
          onReturnOnlineToLobby={online.returnOnlineToLobby}
          onLeaveOnlineRoom={handleLeaveRoom}
        />
      ) : (
        <>
          {/* Pantalla 2: Menú Principal Unificado */}
          <Lobby
            profile={profile}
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
            onUpdateProfile={updateProfile}
          />

          {/* Pantalla 3: Sala de Espera (Bots y/o Amigos) */}
          {online.activeRoom && online.activeRoom.status === 'waiting' && (
            <RoomLobbyModal
              room={online.activeRoom}
              myUser={online.onlineUser}
              onlinePlayers={online.onlinePlayers}
              invitedUids={online.invitedUids}
              disconnectedTimers={online.disconnectedTimers}
              unreadChatCount={unreadChatCount}
              onOpenChat={handleOpenRoomChat}
              onToggleReady={online.toggleRoomReady}
              onChangeCoin={online.changeRoomCoin}
              onUpdateSettings={online.updateActiveRoomSettings}
              onKickMember={online.kickRoomMember}
              onSendInvite={online.sendInviteInRoom}
              onStartOnlineMatch={online.startOnlineMatch}
              onLeaveRoom={handleLeaveRoom}
            />
          )}
        </>
      )}

      {/* Clickable live preview bubble when a message arrives while chat is closed */}
      {onlineRoomCode && !showRoomChat && chatPreviewMsg && (
        <button
          type="button"
          className="chat-preview-toast"
          onClick={handleOpenRoomChat}
        >
          <span className="chat-preview-avatar">{chatPreviewMsg.fromAvatar || '💬'}</span>
          <div className="chat-preview-copy">
            <strong>{chatPreviewMsg.fromName}</strong>
            <span>{chatPreviewMsg.text}</span>
          </div>
          <span className="chat-preview-open">Responder</span>
        </button>
      )}

      {/* Shared Live Room Chat Modal (works in both Waiting Room & Active Match) */}
      {onlineRoomCode && showRoomChat && (
        <RoomChatModal
          roomCode={onlineRoomCode}
          myUid={online.onlineUser.uid}
          messages={roomChatMessages}
          onSendMessage={handleSendRoomChat}
          onClose={handleCloseRoomChat}
        />
      )}

      <InviteToast
        invites={online.incomingInvites}
        onAccept={online.acceptInvite}
        onDecline={online.declineInvite}
      />
    </>
  );
}
