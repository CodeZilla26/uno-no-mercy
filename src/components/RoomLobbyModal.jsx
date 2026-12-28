import React, { useMemo, useState } from 'react';
import {
  BASE_DECK_COUNT,
  BOT_NAMES,
  COIN_SIDES,
  EXPANSION_DECK_COUNT,
} from '../game/constants.js';
import { PRESENCE_STATUS } from '../firebase/presence.js';
import { MAX_ROOM_PLAYERS } from '../firebase/rooms.js';
import { sfx } from '../utils/sound.js';

export default function RoomLobbyModal({
  room,
  myUser,
  onlinePlayers,
  invitedUids,
  disconnectedTimers = {},
  unreadChatCount = 0,
  onOpenChat,
  onToggleReady,
  onChangeCoin,
  onUpdateSettings,
  onKickMember,
  onSendInvite,
  onStartOnlineMatch,
  onLeaveRoom,
}) {
  const [copied, setCopied] = useState(false);
  const [showInvitePanel, setShowInvitePanel] = useState(false);
  const [notice, setNotice] = useState('');
  const [starting, setStarting] = useState(false);

  const members = useMemo(() => room?.membersList || [], [room]);
  const memberIds = useMemo(() => new Set(members.map((m) => m.uid)), [members]);

  const myMember = members.find((m) => m.uid === myUser?.uid) || null;
  const isHost = room?.hostUid === myUser?.uid;

  const humanCount = members.length;
  const maxBotsAllowed = Math.max(0, MAX_ROOM_PLAYERS - humanCount);
  const botFill = Math.min(room?.settings?.botFill || 0, maxBotsAllowed);
  const totalSeatsFilled = humanCount + botFill;
  const emptySeatsCount = Math.max(0, MAX_ROOM_PLAYERS - totalSeatsFilled);

  const nonHostMembers = members.filter((m) => m.uid !== room?.hostUid);
  const allGuestsReady = nonHostMembers.every((m) => m.ready);
  const canHostStart = isHost && totalSeatsFilled >= 2 && allGuestsReady;

  const invitablePlayers = useMemo(() => {
    return onlinePlayers.filter((p) => !memberIds.has(p.uid));
  }, [onlinePlayers, memberIds]);

  const handleCopyCode = async () => {
    if (!room?.code) return;
    sfx.select();
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleStartClick = async () => {
    if (!canHostStart || starting) return;
    sfx.coinFlip();
    setNotice('');
    setStarting(true);
    try {
      if (onStartOnlineMatch) {
        const result = await onStartOnlineMatch(room);
        if (typeof result === 'string' && result) {
          setNotice(result);
        }
      }
    } finally {
      setStarting(false);
    }
  };

  if (!room) return null;

  return (
    <div className="modal-backdrop">
      <div
        className="modal-panel room-lobby-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Sala ${room.code}`}
      >
        {/* Header with Room Code */}
        <div className="room-header">
          <div className="room-code-block">
            <span className="room-code-eyebrow">CÓDIGO DE SALA</span>
            <div className="room-code-row">
              <strong className="room-code-value">{room.code}</strong>
              <button
                type="button"
                className={`btn-copy-code ${copied ? 'copied' : ''}`}
                onClick={handleCopyCode}
              >
                {copied ? '✓ Copiado' : '📋 Copiar'}
              </button>
            </div>
          </div>

          <div className="room-header-actions">
            {onOpenChat && (
              <button
                type="button"
                className="btn-room-chat"
                onClick={() => {
                  sfx.select();
                  onOpenChat();
                }}
              >
                💬 Chat
                {unreadChatCount > 0 && (
                  <span className="chat-inline-badge">
                    {unreadChatCount > 9 ? '9+' : unreadChatCount}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              className={`btn-invite-toggle ${showInvitePanel ? 'active' : ''}`}
              onClick={() => {
                sfx.select();
                setShowInvitePanel((v) => !v);
              }}
            >
              📩 Invitar ({invitablePlayers.length})
            </button>
            <button
              type="button"
              className="btn-logout-sm"
              onClick={onLeaveRoom}
            >
              Salir
            </button>
          </div>
        </div>

        {/* Optional Live Invite Drawer inside Room */}
        {showInvitePanel && (
          <div className="room-invite-drawer">
            <div className="room-invite-head">
              <strong>Invitar jugadores conectados</strong>
              <button
                type="button"
                className="btn-icon-xs"
                onClick={() => setShowInvitePanel(false)}
              >
                ✕
              </button>
            </div>

            {invitablePlayers.length === 0 ? (
              <p className="room-invite-empty">
                No hay otros jugadores en línea fuera de tu sala ahora mismo. Comparte el código <b>{room.code}</b>.
              </p>
            ) : (
              <ul className="room-invite-list">
                {invitablePlayers.map((p) => {
                  const recentlySent = invitedUids.has(p.uid);
                  const isInGame = p.status === PRESENCE_STATUS.IN_GAME;
                  const isInRoom = p.status === PRESENCE_STATUS.IN_ROOM;
                  const isUnavailable = isInGame || isInRoom;

                  return (
                    <li key={p.uid} className="room-invite-row">
                      <div className="online-player-left">
                        <span className="online-row-avatar sm">{p.avatar || '🔥'}</span>
                        <div>
                          <div className="online-row-name">@{p.username}</div>
                          <div className="online-row-sub">
                            {isInGame
                              ? '🔴 En partida'
                              : isInRoom
                                ? '🟡 En sala'
                                : '🟢 Disponible'}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        className={`btn-send-invite ${recentlySent && !isUnavailable ? 'sent' : ''}`}
                        disabled={
                          isUnavailable ||
                          recentlySent ||
                          humanCount >= MAX_ROOM_PLAYERS
                        }
                        onClick={() => onSendInvite(p.uid)}
                      >
                        {isInGame
                          ? 'En partida'
                          : isInRoom
                            ? 'En sala'
                            : recentlySent
                              ? '✓ Enviada'
                              : '📩 Invitar'}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

        {/* 4 Seats Grid */}
        <div className="room-seats-grid">
          {members.map((m) => {
            const memberIsHost = m.uid === room.hostUid;
            const isMe = m.uid === myUser?.uid;
            const disconnectTimer = disconnectedTimers[m.uid] || null;
            const isReconnecting = m.connected === false && Boolean(disconnectTimer);
            return (
              <div
                key={m.uid}
                className={`room-seat-card filled ${m.ready ? 'is-ready' : ''} ${
                  isMe ? 'is-me' : ''
                } ${isReconnecting ? 'is-reconnecting' : ''}`}
              >
                <div className="seat-top">
                  <span className="seat-avatar">{m.avatar || '🔥'}</span>
                  <div className="seat-name-col">
                    <strong>
                      @{m.username} {isMe && <em>(Tú)</em>}
                    </strong>
                    <div className="seat-tags">
                      {memberIsHost && <span className="seat-tag host">👑 Host</span>}
                      <span
                        className={`seat-tag coin-${
                          m.coinSide === COIN_SIDES.NO_MERCY ? 'nomercy' : 'mercy'
                        }`}
                      >
                        {m.coinSide === COIN_SIDES.NO_MERCY ? '🔥 No Mercy' : '🛡️ Mercy'}
                      </span>
                    </div>
                  </div>

                  {isHost && !memberIsHost && (
                    <button
                      type="button"
                      className="btn-kick"
                      title={`Expulsar a @${m.username}`}
                      onClick={() => onKickMember(m.uid)}
                    >
                      ✕
                    </button>
                  )}
                </div>

                <div
                  className={`seat-ready-bar ${
                    isReconnecting
                      ? 'reconnecting'
                      : m.ready
                        ? 'ready'
                        : 'waiting'
                  }`}
                >
                  {isReconnecting
                    ? `📡 Reconectando... (${disconnectTimer.remainingSec}s)`
                    : memberIsHost
                      ? '👑 Anfitrión listo'
                      : m.ready
                        ? '✅ Listo para jugar'
                        : '⏳ Esperando...'}
                </div>
              </div>
            );
          })}

          {Array.from({ length: botFill }).map((_, idx) => (
            <div key={`bot-slot-${idx}`} className="room-seat-card bot-seat">
              <div className="seat-top">
                <span className="seat-avatar">🤖</span>
                <div className="seat-name-col">
                  <strong>{BOT_NAMES[idx] || `Bot ${idx + 1}`}</strong>
                  <div className="seat-tags">
                    <span className="seat-tag bot">Bot de relleno</span>
                  </div>
                </div>
              </div>
              <div className="seat-ready-bar ready">✅ Listo (IA)</div>
            </div>
          ))}

          {Array.from({ length: emptySeatsCount }).map((_, idx) => (
            <button
              key={`empty-slot-${idx}`}
              type="button"
              className="room-seat-card empty-seat"
              onClick={() => {
                sfx.select();
                setShowInvitePanel(true);
              }}
            >
              <span className="empty-plus">＋</span>
              <span>Invitar jugador</span>
            </button>
          ))}
        </div>

        {/* My Coin Picker inside Room */}
        {myMember && (
          <div className="room-my-coin-row">
            <span className="setup-label">Tu Ficha para esta partida:</span>
            <div className="segmented-control two-col">
              <button
                type="button"
                className={myMember.coinSide === COIN_SIDES.MERCY ? 'active mercy-tab' : ''}
                onClick={() => {
                  sfx.coinFlip();
                  onChangeCoin(COIN_SIDES.MERCY);
                }}
              >
                🛡️ Mercy (Defensiva)
              </button>
              <button
                type="button"
                className={myMember.coinSide === COIN_SIDES.NO_MERCY ? 'active' : ''}
                onClick={() => {
                  sfx.coinFlip();
                  onChangeCoin(COIN_SIDES.NO_MERCY);
                }}
              >
                🔥 No Mercy (×2 Toma)
              </button>
            </div>
          </div>
        )}

        {/* Room Settings (Host can edit, Guests see summary) */}
        <div className="room-settings-box">
          <div className="room-settings-head">
            <span>⚙️ Reglas de la sala</span>
            <small>{isHost ? 'Puedes modificar' : 'Configurado por el Host'}</small>
          </div>

          {isHost ? (
            <div className="room-settings-controls">
              <div className="room-setting-line">
                <span>Baraja</span>
                <div className="mini-toggle">
                  <button
                    type="button"
                    className={room.settings?.includeExpansion ? 'active' : ''}
                    onClick={() =>
                      onUpdateSettings({ includeExpansion: true })
                    }
                  >
                    ✨ Exp ({EXPANSION_DECK_COUNT})
                  </button>
                  <button
                    type="button"
                    className={!room.settings?.includeExpansion ? 'active' : ''}
                    onClick={() =>
                      onUpdateSettings({ includeExpansion: false })
                    }
                  >
                    Base ({BASE_DECK_COUNT})
                  </button>
                </div>
              </div>

              <div className="room-setting-line">
                <span>Al tomar</span>
                <div className="mini-toggle">
                  <button
                    type="button"
                    className={room.settings?.drawMode === 'single' ? 'active' : ''}
                    onClick={() => onUpdateSettings({ drawMode: 'single' })}
                  >
                    1 carta
                  </button>
                  <button
                    type="button"
                    className={
                      room.settings?.drawMode === 'until_playable' ? 'active' : ''
                    }
                    onClick={() =>
                      onUpdateSettings({ drawMode: 'until_playable' })
                    }
                  >
                    Hasta jugar
                  </button>
                </div>
              </div>

              <div className="room-setting-line">
                <span>Bots en mesa</span>
                <div className="mini-toggle">
                  {[0, 1, 2, 3, 4, 5]
                    .filter((n) => n <= maxBotsAllowed)
                    .map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={botFill === n ? 'active' : ''}
                        onClick={() => onUpdateSettings({ botFill: n })}
                      >
                        {n}
                      </button>
                    ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="room-settings-readonly">
              <span>
                {room.settings?.includeExpansion
                  ? `✨ Con Expansión (${EXPANSION_DECK_COUNT})`
                  : `Mazo Base (${BASE_DECK_COUNT})`}
              </span>
              <span>
                {room.settings?.drawMode === 'until_playable'
                  ? 'Tomar hasta jugar'
                  : 'Tomar 1 carta'}
              </span>
              <span>Bots: {botFill}</span>
            </div>
          )}
        </div>

        {notice && <div className="room-info-notice">ℹ️ {notice}</div>}

        {/* Bottom CTA */}
        <div className="room-footer-cta">
          {isHost ? (
            <>
              <button
                type="button"
                className="btn-play-giant compact"
                disabled={!canHostStart || starting}
                onClick={handleStartClick}
              >
                {starting
                  ? '⏳ INICIANDO PARTIDA...'
                  : `▶ INICIAR PARTIDA (${totalSeatsFilled}P)`}
              </button>
              {!canHostStart && (
                <small className="room-wait-hint">
                  {totalSeatsFilled < 2
                    ? 'Necesitas al menos 2 jugadores (invita a un amigo o añade 1 Bot).'
                    : 'Esperando a que todos los jugadores pulsen "¡Estoy Listo!".'}
                </small>
              )}
            </>
          ) : (
            <button
              type="button"
              className={`btn-ready-big ${myMember?.ready ? 'is-ready' : ''}`}
              onClick={() => {
                sfx.select();
                onToggleReady(!myMember?.ready);
              }}
            >
              {myMember?.ready ? '⏳ Cancelar Listo' : '✅ ¡ESTOY LISTO!'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
