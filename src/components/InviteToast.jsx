import React from 'react';
import { sfx } from '../utils/sound.js';

export default function InviteToast({ invites, onAccept, onDecline }) {
  if (!invites || invites.length === 0) return null;

  const latest = invites[0];

  return (
    <div className="invite-toast-wrap" role="alert" aria-live="polite">
      <div className="invite-toast-card">
        <div className="invite-toast-top">
          <span className="invite-toast-avatar">{latest.fromAvatar || '🔥'}</span>
          <div className="invite-toast-text">
            <strong>
              @{latest.fromUsername} te invitó a jugar
            </strong>
            <span>
              Sala <b>{latest.roomCode}</b>
              {invites.length > 1 ? ` · +${invites.length - 1} más` : ''}
            </span>
          </div>
        </div>

        <div className="invite-toast-actions">
          <button
            type="button"
            className="btn-invite-accept"
            onClick={() => {
              sfx.coinFlip();
              onAccept(latest);
            }}
          >
            ✓ Aceptar
          </button>
          <button
            type="button"
            className="btn-invite-decline"
            onClick={() => {
              sfx.select();
              onDecline(latest);
            }}
          >
            ✕
          </button>
        </div>
      </div>
    </div>
  );
}
