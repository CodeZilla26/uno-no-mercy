import React, { useEffect, useRef, useState } from 'react';
import { sfx } from '../utils/sound.js';

const QUICK_PHRASES = [
  '¡Sin piedad! 😈',
  '¡Noooo! 😱',
  '¡Buena jugada! 👏',
  '¡GG! 🏆',
  '¡Espera! 😅',
];

function formatTime(ts) {
  if (!ts) return '';
  try {
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export default function RoomChatModal({
  roomCode,
  myUid,
  messages,
  onSendMessage,
  onClose,
}) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);

  // Auto-scroll to newest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const sendText = async (rawText) => {
    const clean = String(rawText || '').trim();
    if (!clean || sending) return;
    setSending(true);
    try {
      sfx.select();
      await onSendMessage(clean);
      setDraft('');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendText(draft);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-panel room-chat-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`Chat de la sala ${roomCode}`}
      >
        <div className="room-chat-head">
          <div className="room-chat-title">
            <h2>💬 Chat de Sala</h2>
            {roomCode && <span className="chat-room-chip">{roomCode}</span>}
          </div>
          <button
            type="button"
            className="btn-icon"
            onClick={onClose}
            aria-label="Cerrar chat"
          >
            ✕
          </button>
        </div>

        <div className="room-chat-messages">
          {messages.length === 0 ? (
            <div className="chat-empty-state">
              <span>💬</span>
              <strong>Aún no hay mensajes</strong>
              <p>Escribe algo o toca una frase rápida para conversar con la sala.</p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMine = msg.fromUid === myUid;
              return (
                <div
                  key={msg.id}
                  className={`chat-bubble-row ${isMine ? 'mine' : 'theirs'}`}
                >
                  {!isMine && (
                    <span className="chat-msg-avatar" aria-hidden="true">
                      {msg.fromAvatar || '🔥'}
                    </span>
                  )}
                  <div className="chat-bubble">
                    <div className="chat-bubble-meta">
                      <strong>{isMine ? 'Tú' : msg.fromName}</strong>
                      <span>{formatTime(msg.createdAt)}</span>
                    </div>
                    <p>{msg.text}</p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {/* 1-Tap Quick Phrases */}
        <div className="chat-quick-strip">
          {QUICK_PHRASES.map((phrase) => (
            <button
              key={phrase}
              type="button"
              className="chat-quick-chip"
              disabled={sending}
              onClick={() => sendText(phrase)}
            >
              {phrase}
            </button>
          ))}
        </div>

        {/* Composer */}
        <form className="chat-composer" onSubmit={handleSubmit}>
          <input
            type="text"
            maxLength={140}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Escribe un mensaje..."
            disabled={sending}
            aria-label="Mensaje de chat"
          />
          <button
            type="submit"
            className="btn-chat-send"
            disabled={sending || !draft.trim()}
          >
            Enviar
          </button>
        </form>
      </div>
    </div>
  );
}
